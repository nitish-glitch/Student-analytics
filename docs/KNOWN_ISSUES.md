# Known Issues & Technical Limitations — EduAI

This file tracks verified gaps, technical limitations, and future improvements without losing focus on the current module.

---

## 1. Active Project / Codebase Items
1. **Personal Gemini API Key Live Testing & Free-Tier Rate / Token Limits**:
   * Replaced the earlier restricted college key (`403 PERMISSION_DENIED`) with a personal Google AI Studio API key in `backend/.env`, verified `19` `generateContent`-capable Gemini models, and enabled `AI_ENABLED=true` for local testing.
   * **Token Budget Observation**: `gemini-3.6-flash` allocates reasoning/thinking tokens inside `max_output_tokens`, so structured Career Roadmap generation truncated under `2048` tokens. Defaults were increased to `AI_MAX_OUTPUT_TOKENS=4096` and `AI_TIMEOUT_MS=45000` (with concise milestone prompting in `career.py` and `MAX_TOKENS` detection in `ai_service.py`), resolving the issue across all 8 AI features.
   * *Free-tier caution*: Still subject to Google AI Studio free-tier RPM/TPM quotas; avoid rapid repeated bulk clicks during manual testing.
2. **Unused Legacy Dashboard Starter Files**:
   * `frontend/src/components/dashboard/` still contains 8 unused starter components from an earlier layout iteration (`AiRecommendationsCard.jsx`, `ContinueLearningSection.jsx`, `DailyGoalsCard.jsx`, `RecentNotesCard.jsx`, `SectionCard.jsx`, `SubjectProgressGrid.jsx`, `UpcomingExamsCard.jsx`, `WelcomeBanner.jsx`). Preserved intentionally; can be removed in a dedicated cleanup if desired.
3. **In-Memory Rate Limiter Scope**:
   * `PerUserRateLimiter` (`ai_service.py`) and `auth_rate_limiter` (`security_hardening.py`) store timestamps in process memory for single-worker local Uvicorn runs; multi-worker production deployments in `Module 11` would use shared Redis storage.
4. **OCR for Scanned PDFs & Async Extraction Queue**:
   * `pypdf` extracts embedded PDF text only (scanned image PDFs report `no_text`). Large extractions run synchronously per request; background workers and OCR are deferred beyond Module 9. Stale `"processing"` documents older than 30 minutes can be recovered safely via `recover_stale_processing_documents()`.
5. **Account Admin Provisioning**:
   * No default admin credentials exist in code or DB. When ready to test `Administration`, promote/create an admin interactively using `backend/scripts/provision_admin.py` after reviewing it.
