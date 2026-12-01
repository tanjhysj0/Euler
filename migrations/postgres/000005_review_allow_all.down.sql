-- 回退到仅支持 manual/machine 的约束；allow_all 收敛为 manual。
UPDATE review_settings SET mode = 'manual' WHERE mode = 'allow_all';

ALTER TABLE review_settings DROP CONSTRAINT review_settings_mode_check;

ALTER TABLE review_settings ADD CONSTRAINT review_settings_mode_check
    CHECK (mode IN ('manual', 'machine'));
