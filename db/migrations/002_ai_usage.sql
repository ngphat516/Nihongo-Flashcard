-- Hạn mức AI tạo thẻ (AI4): số lần gọi POST /api/ai/cards của mỗi user trong một ngày (giờ Việt Nam).
-- DELETE /api/me/data không xóa bảng này, để xóa dữ liệu không mở lại được hạn mức trong ngày.
-- refunded_count: số lượt đã hoàn trong ngày vì Gemini dừng giữa chừng (bị cắt, bị chặn, quá giờ). Gemini có thể đã
-- tính phí các lần này nên chỉ hoàn có giới hạn (server/routes/ai.js), tránh PDF cố tình gây lỗi để gọi không giới hạn.
CREATE TABLE ai_usage (
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_key        TEXT NOT NULL CHECK (day_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'), -- YYYY-MM-DD
  used_count     INT  NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  refunded_count INT  NOT NULL DEFAULT 0 CHECK (refunded_count >= 0),
  updated_at     BIGINT NOT NULL,
  PRIMARY KEY (user_id, day_key)
);

-- Role của app chỉ đọc/ghi, giống 4 bảng ở 001. Role chưa tạo thì người tạo role phải cấp quyền bảng này.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nholau_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ai_usage TO nholau_app;
  END IF;
END $$;
