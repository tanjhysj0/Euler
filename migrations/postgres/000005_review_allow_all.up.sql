-- 审核模式新增 allow_all（完全访问）：不经审批直接在本机执行。
ALTER TABLE review_settings DROP CONSTRAINT review_settings_mode_check;

ALTER TABLE review_settings ADD CONSTRAINT review_settings_mode_check
    CHECK (mode IN ('manual', 'machine', 'allow_all'));
