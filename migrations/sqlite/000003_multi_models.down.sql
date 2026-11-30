-- 回滚到单模型配置：取模型列表的第一个元素作为单值模型。
ALTER TABLE model_profiles ADD COLUMN model TEXT NOT NULL DEFAULT '';

UPDATE model_profiles SET model = COALESCE(json_extract(models, '$[0]'), '');

ALTER TABLE model_profiles DROP COLUMN models;

ALTER TABLE sessions DROP COLUMN model;
