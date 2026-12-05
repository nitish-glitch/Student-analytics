# Known Issues & Technical Limitations — EduAI

This file tracks verified gaps, technical limitations, and future improvements without losing focus on the current module.

---

## 1. Active Project / Codebase Items
1. **College Google Account Gemini Free-Tier Restriction (`403 PERMISSION_DENIED`)**:
   * The configured `GEMINI_API_KEY` from the college Google account authenticates against the Gemini API catalog (`models.list()` works), but `generate_content` returns `403`: *"The Gemini API free tier is not available for this project."*
   * *Workaround / Next step*: Keep `AI_ENABLED=false` during offline/fallback operation, or replace `GEMINI_API_KEY` in `backend/.env` with a key generated from a personal `@gmail.com` Google AI Studio account when ready to test live AI responses.
2. **Unused Legacy Dashboard Starter Files**:
   * `frontend/src/components/dashboard/` still contains 8 unused starter components from an earlier layout iteration (`AiRecommendationsCard.jsx`, `ContinueLearningSection.jsx`, `DailyGoalsCard.jsx`, `RecentNotesCard.jsx`, `SectionCard.jsx`, `SubjectProgressGrid.jsx`, `UpcomingExamsCard.jsx`, `WelcomeBanner.jsx`). Preserved intentionally; can be removed in a dedicated cleanup if desired.
3. **In-Memory Rate Limiter Scope**:
   * `PerUserRateLimiter` (`ai_service.py`) and `auth_rate_limiter` (`security_hardening.py`) store timestamps in process memory for single-worker local Uvicorn runs; multi-worker production deployments in `Module 11` would use shared Redis storage.
4. **OCR for Scanned PDFs & Async Extraction Queue**:
   * `pypdf` extracts embedded PDF text only (scanned image PDFs report `no_text`). Large extractions run synchronously per request; background workers and OCR are deferred beyond Module 9. Stale `"processing"` documents older than 30 minutes can be recovered safely via `recover_stale_processing_documents()`.
5. **Account Admin Provisioning**:
   * No default admin credentials exist in code or DB. When ready to test `Administration`, promote/create an admin interactively using `backend/scripts/provision_admin.py` after reviewing it.
