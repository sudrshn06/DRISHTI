from pydantic import BaseModel, Field

class CaseExportRequest(BaseModel):
    """
    Schema for customized complaint drafts and notes submitted for ZIP evidence compilation.
    """
    model_config = {"extra": "forbid"}
    complaint_draft: str = Field(..., max_length=65536, description="Factual complaint/enforcement text edited by the officer")
    officer_notes: str = Field("", max_length=65536, description="Custom inspector remarks or context notes")
