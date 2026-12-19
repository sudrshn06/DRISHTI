$ErrorActionPreference = "Stop"

$path = Join-Path (Get-Location) "backend\app\services\gemini_package_reader.py"

if (-not (Test-Path $path)) {
    throw "Run this from the DRISHTI repository root. Missing: $path"
}

$text = [System.IO.File]::ReadAllText($path)

$old = @'
        except (json.JSONDecodeError, ValidationError, ValueError, TypeError):
            logger.warning("Gemini returned an invalid structured response; continuing with existing OCR flow.")
            return self._fallback(GeminiAnalysisStatus.INVALID_RESPONSE, "SCHEMA_VALIDATION_FAILED")
'@

$new = @'
        except ValidationError as exc:
            logger.warning(
                "Gemini structured response failed local validation: %s",
                exc.errors(include_url=False),
            )
            return self._fallback(GeminiAnalysisStatus.INVALID_RESPONSE, "SCHEMA_VALIDATION_FAILED")
        except (json.JSONDecodeError, ValueError, TypeError):
            logger.warning("Gemini returned an invalid structured response; continuing with existing OCR flow.")
            return self._fallback(GeminiAnalysisStatus.INVALID_RESPONSE, "SCHEMA_VALIDATION_FAILED")
'@

$old = $old.TrimEnd()
$new = $new.TrimEnd()

if ($text.Contains($old)) {
    $text = $text.Replace($old, $new)
} else {
    $oldCRLF = $old -replace "`n", "`r`n"
    $newCRLF = $new -replace "`n", "`r`n"

    if ($text.Contains($oldCRLF)) {
        $text = $text.Replace($oldCRLF, $newCRLF)
    } elseif ($text.Contains("Gemini structured response failed local validation: %s")) {
        Write-Host "Detailed Gemini validation logging is already installed." -ForegroundColor Yellow
        exit 0
    } else {
        throw "Expected validation exception block not found. No changes written."
    }
}

[System.IO.File]::WriteAllText(
    $path,
    $text,
    [System.Text.UTF8Encoding]::new($false)
)

Write-Host ""
Write-Host "Detailed Gemini schema-validation logging installed." -ForegroundColor Green
Write-Host "No model, OCR, legal-rule, schema, or database behavior was changed."
Write-Host "Rebuild backend, retry ONE front image, then inspect the exact validation error."
