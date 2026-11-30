-- 一条模型配置可包含多个模型：model_profiles.model 单值列改为 models 列表列，
-- 同时把会话当前使用的具体模型记录到 sessions.model。

-- 先补会话的模型列，并用配置原有的单一模型回填，保证历史会话可以继续运行。
ALTER TABLE sessions ADD COLUMN model text NOT NULL DEFAULT '';

UPDATE sessions AS s
SET model = COALESCE(mp.model, '')
FROM model_profiles AS mp
WHERE mp.id = s.model_profile_id AND s.model = '';

-- 把单值模型迁移为模型列表（JSON 数组），默认值兼容尚未写入的行。
ALTER TABLE model_profiles ADD COLUMN models jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE model_profiles SET models = jsonb_build_array(model);

ALTER TABLE model_profiles DROP COLUMN model;
