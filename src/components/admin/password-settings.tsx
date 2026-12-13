"use client";

import { useState } from "react";
import { RotateCcw, Save } from "lucide-react";

import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  Field,
  Input,
  Spinner,
  ToggleRow,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast";
import { policyHints } from "@/lib/password-hints";
import { uniqueChars } from "@/lib/password-chars";
import { defaultConfig, type PasswordPolicy } from "@/server/config/schema";
import {
  saveAdminSection,
  useAdminConfig,
  type AdminConfigResponse,
} from "@/components/admin/use-admin-config";

const ENTROPY_MIN = 0;
const ENTROPY_MAX = 4;
const LENGTH_MAX = 256;

function clampEntropy(value: number): number {
  if (!Number.isFinite(value)) return ENTROPY_MIN;
  return Math.min(ENTROPY_MAX, Math.max(ENTROPY_MIN, Math.trunc(value)));
}

function clampLength(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(LENGTH_MAX, Math.max(0, Math.trunc(value)));
}

export function PasswordSettings() {
  const { data, setData, loading, error } = useAdminConfig();

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> 正在读取配置…
      </div>
    );
  }

  if (!data) {
    return <Alert variant="error">{error ?? "配置加载失败"}</Alert>;
  }

  return <PasswordForm data={data} onSaved={setData} />;
}

function PasswordForm({
  data,
  onSaved,
}: {
  data: AdminConfigResponse;
  onSaved: (data: AdminConfigResponse) => void;
}) {
  const [policy, setPolicy] = useState<PasswordPolicy>(data.config.password);
  const [forbiddenWords, setForbiddenWords] = useState(
    data.config.password.forbiddenWords.join(", "),
  );
  const [saving, setSaving] = useState<"length" | "combo" | null>(null);
  const toast = useToast();

  function update<K extends keyof PasswordPolicy>(key: K, value: PasswordPolicy[K]) {
    setPolicy((current) => ({ ...current, [key]: value }));
  }

  function updateMinLength(value: number) {
    setPolicy((current) => {
      const next = clampLength(value);
      return {
        ...current,
        minLength: current.maxLength > 0 && next > current.maxLength ? current.maxLength : next,
      };
    });
  }

  function updateMaxLength(value: number) {
    // 输入过程中允许暂时低于最小长度，避免打断 10-99 这类多位数的输入；失焦时收敛。
    setPolicy((current) => ({ ...current, maxLength: clampLength(value) }));
  }

  function normalizeMaxLength() {
    setPolicy((current) =>
      current.maxLength > 0 && current.maxLength < current.minLength
        ? { ...current, maxLength: current.minLength }
        : current,
    );
  }

  function restoreLengthDefaults() {
    const defaults = defaultConfig().password;
    setPolicy((current) => ({
      ...current,
      minLength: defaults.minLength,
      maxLength: defaults.maxLength,
      minLower: defaults.minLower,
      minUpper: defaults.minUpper,
      minDigit: defaults.minDigit,
      minSpecial: defaults.minSpecial,
      specialChars: defaults.specialChars,
      forbiddenChars: defaults.forbiddenChars,
    }));
  }

  function restoreComboDefaults() {
    const defaults = defaultConfig().password;
    setPolicy((current) => ({
      ...current,
      diffLogin: defaults.diffLogin,
      noReuse: defaults.noReuse,
      entropyCheck: defaults.entropyCheck,
      minEntropy: defaults.minEntropy,
    }));
    setForbiddenWords(defaults.forbiddenWords.join(", "));
  }

  async function handleSave(target: "length" | "combo") {
    if (policy.maxLength > 0 && policy.minLength > policy.maxLength) {
      setPolicy((current) => ({ ...current, maxLength: current.minLength }));
      toast.error("最小长度不能大于最大长度");
      return;
    }

    setSaving(target);
    try {
      const nextPolicy = {
        ...policy,
        specialChars: uniqueChars(policy.specialChars),
        forbiddenChars: uniqueChars(policy.forbiddenChars),
        forbiddenWords: forbiddenWords
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      };
      const result = await saveAdminSection("password", nextPolicy, data.versions.password);
      setPolicy(nextPolicy);
      onSaved({
        ...data,
        versions: { ...data.versions, password: result.version },
        config: { ...data.config, password: nextPolicy },
      });
      toast.success("密码规则已保存。");
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setSaving(null);
    }
  }

  const hints = policyHints(policy);

  return (
    <div className="space-y-5">
      <Alert variant="info">
        本地规则只用于提前提示；最终是否允许由 AD 域策略决定。应用会把 AD
        返回的策略错误转换为可读提示。
      </Alert>

      <Card>
        <CardHeader
          title="长度与字符"
          description="0 表示不限制该项；特殊字符留空表示所有非字母数字字符。"
        />
        <CardContent className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-border">
            <section className="space-y-3 lg:pr-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">长度限制</p>
              <div className="space-y-4">
                <Field label="最小长度" htmlFor="minLength">
                  <Input
                    id="minLength"
                    type="number"
                    value={policy.minLength}
                    onChange={(event) => updateMinLength(Number(event.target.value))}
                  />
                </Field>
                <Field label="最大长度" htmlFor="maxLength">
                  <Input
                    id="maxLength"
                    type="number"
                    value={policy.maxLength}
                    onChange={(event) => updateMaxLength(Number(event.target.value))}
                    onBlur={normalizeMaxLength}
                  />
                </Field>
              </div>
            </section>

            <section className="space-y-3 lg:px-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">字符类别</p>
              <div className="space-y-4">
                <Field label="最少小写字母" htmlFor="minLower">
                  <Input
                    id="minLower"
                    type="number"
                    value={policy.minLower}
                    onChange={(event) =>
                      update("minLower", clampLength(Number(event.target.value)))
                    }
                  />
                </Field>
                <Field label="最少大写字母" htmlFor="minUpper">
                  <Input
                    id="minUpper"
                    type="number"
                    value={policy.minUpper}
                    onChange={(event) =>
                      update("minUpper", clampLength(Number(event.target.value)))
                    }
                  />
                </Field>
                <Field label="最少数字" htmlFor="minDigit">
                  <Input
                    id="minDigit"
                    type="number"
                    value={policy.minDigit}
                    onChange={(event) =>
                      update("minDigit", clampLength(Number(event.target.value)))
                    }
                  />
                </Field>
                <Field label="最少特殊字符" htmlFor="minSpecial">
                  <Input
                    id="minSpecial"
                    type="number"
                    value={policy.minSpecial}
                    onChange={(event) =>
                      update("minSpecial", clampLength(Number(event.target.value)))
                    }
                  />
                </Field>
              </div>
            </section>

            <section className="space-y-3 lg:pl-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                特殊与禁止字符
              </p>
              <div className="space-y-4">
                <Field
                  label="自定义特殊字符"
                  htmlFor="specialChars"
                  hint="用于「最少特殊字符」统计；留空表示所有非字母数字字符"
                >
                  <Input
                    id="specialChars"
                    value={policy.specialChars}
                    onChange={(event) => update("specialChars", event.target.value)}
                    onBlur={(event) => update("specialChars", uniqueChars(event.target.value))}
                  />
                </Field>
                <Field label="禁止字符" htmlFor="forbiddenChars" hint="密码中不能出现这些字符">
                  <Input
                    id="forbiddenChars"
                    value={policy.forbiddenChars}
                    onChange={(event) => update("forbiddenChars", event.target.value)}
                    onBlur={(event) => update("forbiddenChars", uniqueChars(event.target.value))}
                  />
                </Field>
              </div>
            </section>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-5">
            <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
              <Button variant="secondary" onClick={restoreLengthDefaults}>
                <RotateCcw className="size-4" />
                恢复默认
              </Button>
            </Tooltip>
            <Button loading={saving === "length"} onClick={() => void handleSave("length")}>
              <Save className="size-4" />
              保存
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="组合与禁用规则" description="禁止词、组合限制与强度预检。" />
        <CardContent className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-border">
            <section className="space-y-3 lg:pr-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">禁止词</p>
              <Input
                id="forbiddenWords"
                aria-label="禁止词"
                value={forbiddenWords}
                onChange={(event) => setForbiddenWords(event.target.value)}
                placeholder="company, password, admin"
              />
              <p className="text-xs text-muted">逗号分隔，不区分大小写</p>
            </section>

            <section className="space-y-3 lg:px-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">组合限制</p>
              <div className="space-y-3">
                <ToggleRow
                  label="不能与登录名相同"
                  description="新密码不能与登录名相同"
                  checked={policy.diffLogin}
                  onChange={(value) => update("diffLogin", value)}
                />
                <ToggleRow
                  label="不能与旧密码相同"
                  description="AD 密码历史策略仍会再次校验"
                  checked={policy.noReuse}
                  onChange={(value) => update("noReuse", value)}
                />
              </div>
            </section>

            <section className="space-y-3 lg:pl-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">强度预检</p>
              <ToggleRow
                label="启用密码强度预检"
                description="使用 zxcvbn 估算强度"
                checked={policy.entropyCheck}
                onChange={(value) => update("entropyCheck", value)}
              />
              {policy.entropyCheck ? (
                <div className="mt-4 max-w-xs">
                  <Field label="最低强度等级" htmlFor="minEntropy" hint="0 最弱，4 最强">
                    <Input
                      id="minEntropy"
                      type="number"
                      step={1}
                      value={policy.minEntropy}
                      onChange={(event) =>
                        update("minEntropy", clampEntropy(Number(event.target.value)))
                      }
                    />
                  </Field>
                </div>
              ) : null}
            </section>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-5">
            <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
              <Button variant="secondary" onClick={restoreComboDefaults}>
                <RotateCcw className="size-4" />
                恢复默认
              </Button>
            </Tooltip>
            <Button loading={saving === "combo"} onClick={() => void handleSave("combo")}>
              <Save className="size-4" />
              保存
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="规则预览"
          description="用户在修改/重置密码页面看到的提示。其中「不能与旧密码相同」仅在修改密码页面显示和校验。"
        />
        <CardContent>
          {hints.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              当前没有启用本地长度或字符类别提示。
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {hints.map((hint) => (
                <li
                  key={hint}
                  className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs text-slate-600 dark:text-slate-300"
                >
                  {hint}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
