$ErrorActionPreference = "Stop"

$root = Get-Location
$servicePath = Join-Path $root "backend\app\services\gemini_package_reader.py"
$testPath = Join-Path $root "backend\tests\backend\test_gemini_stage1.py"

if (-not (Test-Path $servicePath)) {
    throw "Run this from the DRISHTI repository root. Missing: $servicePath"
}
if (-not (Test-Path $testPath)) {
    throw "Run this from the DRISHTI repository root. Missing: $testPath"
}

$service = [System.IO.File]::ReadAllText($servicePath)
$tests = [System.IO.File]::ReadAllText($testPath)

# 1) Add a fail-closed sanitizer that drops only ungrounded Gemini placeholders.
if (-not $service.Contains("def _prune_ungrounded_gemini_placeholders(")) {
    $marker = @'
def build_gemini_prompt(view_id: str, capture_id: Optional[str] = None) -> str:
'@

    $helper = @'
_GEMINI_SINGLE_OBSERVATION_FIELDS = (
    "mrp",
    "net_quantity",
    "country_of_origin",
    "common_generic_name",
    "brand_trade_name",
    "consumer_care",
    "unit_sale_price",
    "qr_common_name_instruction",
    "fssai_licence",
    "ingredients",
    "allergens",
    "nutrition",
    "veg_non_veg",
)

_GEMINI_LIST_OBSERVATION_FIELDS = (
    "manufacturer_packer_importer",
    "dates",
)


def _prune_ungrounded_gemini_placeholders(payload: dict) -> dict:
    """Drop advisory observations that lack the required visible-text grounding.

    Gemini can occasionally emit an optional observation object with empty
    ``raw_text`` / ``evidence_note`` instead of omitting that observation.
    The local schema correctly rejects such an ungrounded observation, but
    rejecting the entire otherwise-valid response discards useful advisory
    observations from the same image.

    This sanitizer is deliberately fail-closed: an observation missing either
    required grounding string is discarded rather than accepted or invented.
    Authoritative OCR and legal-rule inputs are unchanged.
    """
    if not isinstance(payload, dict):
        return payload

    declarations = payload.get("declarations")
    if isinstance(declarations, dict):
        declarations = dict(declarations)

        for field in _GEMINI_SINGLE_OBSERVATION_FIELDS:
            observation = declarations.get(field)
            if isinstance(observation, dict):
                raw_text = str(observation.get("raw_text") or "").strip()
                evidence_note = str(observation.get("evidence_note") or "").strip()
                if not raw_text or not evidence_note:
                    logger.warning(
                        "Discarding ungrounded Gemini %s placeholder with blank raw_text/evidence_note.",
                        field,
                    )
                    declarations.pop(field, None)

        for field in _GEMINI_LIST_OBSERVATION_FIELDS:
            observations = declarations.get(field)
            if isinstance(observations, list):
                grounded = []
                for observation in observations:
                    if not isinstance(observation, dict):
                        grounded.append(observation)
                        continue
                    raw_text = str(observation.get("raw_text") or "").strip()
                    evidence_note = str(observation.get("evidence_note") or "").strip()
                    if raw_text and evidence_note:
                        grounded.append(observation)
                    else:
                        logger.warning(
                            "Discarding ungrounded Gemini %s list item with blank raw_text/evidence_note.",
                            field,
                        )
                declarations[field] = grounded

        payload = dict(payload)
        payload["declarations"] = declarations

    suggestions = payload.get("context_suggestions")
    if isinstance(suggestions, list):
        grounded_suggestions = []
        for suggestion in suggestions:
            if not isinstance(suggestion, dict):
                grounded_suggestions.append(suggestion)
                continue
            evidence = suggestion.get("evidence")
            if isinstance(evidence, list) and any(str(item).strip() for item in evidence):
                grounded_suggestions.append(suggestion)
            else:
                logger.warning(
                    "Discarding ungrounded Gemini context suggestion with no evidence."
                )
        payload = dict(payload)
        payload["context_suggestions"] = grounded_suggestions

    return payload


def build_gemini_prompt(view_id: str, capture_id: Optional[str] = None) -> str:
'@

    $markerTrim = $marker.TrimEnd()
    $helperTrim = $helper.TrimEnd()
    if ($service.Contains($markerTrim)) {
        $service = $service.Replace($markerTrim, $helperTrim)
    } else {
        $markerCRLF = $markerTrim -replace "`n", "`r`n"
        $helperCRLF = $helperTrim -replace "`n", "`r`n"
        if ($service.Contains($markerCRLF)) {
            $service = $service.Replace($markerCRLF, $helperCRLF)
        } else {
            throw "Could not find build_gemini_prompt insertion point. No files written."
        }
    }
}

# 2) Sanitize the decoded Gemini JSON before strict local validation.
$oldParse = '            parsed = GeminiModelPayload.model_validate(json.loads(response_text))'
$newParse = @'
            parsed_payload = _prune_ungrounded_gemini_placeholders(
                json.loads(response_text)
            )
            parsed = GeminiModelPayload.model_validate(parsed_payload)
'@.TrimEnd()

if ($service.Contains($oldParse)) {
    $service = $service.Replace($oldParse, $newParse)
} elseif (-not $service.Contains("_prune_ungrounded_gemini_placeholders(`n                json.loads(response_text)")) {
    # CRLF-safe fallback / already-patched detection.
    if (-not $service.Contains("parsed_payload = _prune_ungrounded_gemini_placeholders(")) {
        throw "Could not find Gemini payload validation line. No files written."
    }
}

# 3) Add a regression test: blank optional placeholders must not discard valid Gemini data.
if (-not $tests.Contains("test_blank_optional_gemini_placeholders_do_not_reject_valid_response")) {
    $testMarker = @'
@pytest.mark.asyncio
async def test_invalid_gemini_json_degrades_without_candidates():
'@

    $newTest = @'
@pytest.mark.asyncio
async def test_blank_optional_gemini_placeholders_do_not_reject_valid_response():
    model_payload = {
        "raw_visible_text": [],
        "context_suggestions": [],
        "declarations": {
            "brand_trade_name": {
                "raw_text": "TATA sampann",
                "value": "TATA sampann",
                "confidence": 0.99,
                "uncertain": False,
                "contradiction": False,
                "evidence_note": "Brand text is clearly visible",
            },
            "allergens": {
                "raw_text": "",
                "value": "",
                "confidence": 0.0,
                "uncertain": True,
                "contradiction": False,
                "evidence_note": "",
            },
            "nutrition": {
                "raw_text": "",
                "value": "",
                "confidence": 0.0,
                "uncertain": True,
                "contradiction": False,
                "evidence_note": "",
            },
        },
        "uncertainty_flags": [],
        "contradiction_flags": [],
    }

    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "responseId": "placeholder-prune-success",
                "candidates": [{
                    "finishReason": "STOP",
                    "content": {"parts": [{"text": json.dumps(model_payload)}]},
                }],
            },
        )

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    try:
        reader = GeminiPackageReader(
            enabled=True,
            api_key="test-key",
            model="test-model",
            client=client,
        )
        result = await reader.analyze_package(
            image_bytes=b"image",
            media_type="image/png",
            view_id="FRONT",
        )
    finally:
        await client.aclose()

    assert result.status == GeminiAnalysisStatus.SUCCEEDED
    assert result.metadata.response_id == "placeholder-prune-success"
    assert result.declarations.brand_trade_name.value == "TATA sampann"
    assert result.declarations.allergens is None
    assert result.declarations.nutrition is None


@pytest.mark.asyncio
async def test_invalid_gemini_json_degrades_without_candidates():
'@

    $testMarkerTrim = $testMarker.TrimEnd()
    $newTestTrim = $newTest.TrimEnd()
    if ($tests.Contains($testMarkerTrim)) {
        $tests = $tests.Replace($testMarkerTrim, $newTestTrim)
    } else {
        $testMarkerCRLF = $testMarkerTrim -replace "`n", "`r`n"
        $newTestCRLF = $newTestTrim -replace "`n", "`r`n"
        if ($tests.Contains($testMarkerCRLF)) {
            $tests = $tests.Replace($testMarkerCRLF, $newTestCRLF)
        } else {
            throw "Could not find test insertion point. No files written."
        }
    }
}

[System.IO.File]::WriteAllText(
    $servicePath,
    $service,
    [System.Text.UTF8Encoding]::new($false)
)
[System.IO.File]::WriteAllText(
    $testPath,
    $tests,
    [System.Text.UTF8Encoding]::new($false)
)

Write-Host ""
Write-Host "Permanent Gemini placeholder handling applied." -ForegroundColor Green
Write-Host "Blank/ungrounded optional Gemini observations are now dropped individually."
Write-Host "Valid Gemini observations from the same response are preserved."
Write-Host "No OCR, legal rules, database, model, or officer-authority logic was changed."
Write-Host ""
Write-Host "Next:"
Write-Host "  docker compose up -d --build backend"
Write-Host "  docker compose exec backend pytest tests/backend/test_gemini_stage1.py -q"
