export const ACTION_LABELS: Record<string, string> = {
  "password.change": "修改密码",
  "password.reset_request": "申请重置密码",
  "password.reset": "重置密码",
  "admin.login": "管理员登录",
  "admin.logout": "管理员退出",
  "admin.config_save": "保存配置",
  "admin.asset_upload": "上传品牌资源",
  "admin.ad_test": "AD 连接测试",
  "admin.mail_test": "邮件测试",
  "admin.audit.export": "导出审计日志",
  "admin.audit.clear": "清空审计日志",
  "admin.audit.cleanup": "清理过期审计日志",
};

export const AUDIT_ACTIONS = Object.keys(ACTION_LABELS);

export const RESULT_LABELS: Record<string, string> = {
  success: "成功",
  failure: "失败",
};

export const AUDIT_RESULTS = [
  { value: "success", label: "成功" },
  { value: "failure", label: "失败" },
] as const;
