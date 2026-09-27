# 暂时隐藏备案号展示与设置入口

## 目的与范围

按用户要求暂时隐藏备案号相关 UI。改动仅两处模板注释，不改后端字段、数据库列与接口行为。

## 修改

- `blog-frontend/kuailemao-blog/src/components/Layout/Footer/index.vue`：注释掉页脚「备案号」展示行。
- `blog-frontend/kuailemao-admin/src/pages/blog/info/web-info/index.vue`：注释掉网站信息表单的「备案信息」输入项。`formData` 为整对象响应式（`reactive(props.info)`），隐藏该项后 `recordInfo` 仍随保存提交，已存值不会被清空。

## 明确不动的地方

- 后端 `WebsiteInfo` 实体、`WebsiteInfoDTO`、`WebsiteInfoVO` 的 `recordInfo` 字段及数据库列全部保留，接口照常返回该字段。
- 管理端全局页脚组件的 `icp` prop 本就从未被传入（`v-if="icp"` 恒假），无需改动。

## 恢复方式

取消两处模板注释即可，无需任何数据或接口操作。

## 验证

- 博客前端生产构建通过（43.00s，exit 0）；管理端 vue-tsc 对修改文件无错误（仅存在两个与本次无关的既有类型错误，位于 system/role 与 system/server-monitoring）。
- 页脚备案号不再展示；管理端表单不再出现备案信息项；保存网站信息不影响已存备案值。
