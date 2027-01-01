# Scholarium

批量采集高校教师主页的教师简介与邮箱，提供 C# / WinUI 3 桌面界面和原版 Web 界面，并支持导出 Excel。

## 功能

- 粘贴多个教师主页 URL，逐条采集
- 提取页面正文中的教师简介，并尝试从页面及 PDF 附件中提取邮箱
- 实时日志与统计：总计、有内容、无内容、无效
- 结果表格预览，支持按列复制
- 导出 xlsx 文件

## 启动

### 原版 Web 界面（Windows / macOS / Linux）

需要 Python 3.9 或更高版本。在仓库根目录运行：

```bash
python -m pip install -r requirements.txt
python src/Main.py
```

服务启动后会自动打开浏览器。也可手动访问 `http://127.0.0.1:5080`。按 Ctrl+C 停止服务。

### Windows 桌面版

在 Windows 10 2004 或更高版本、Windows 11（x64）上打开 `dist/Scholarium/Scholarium.exe`。移动应用时请保留整个 Scholarium 目录。发布包包含 .NET、Windows App SDK、Python 和采集依赖。

桌面版使用 C# 和 WinUI 3，主题自动跟随 Windows 的深浅色设置。采集和导出由独立 Python 进程完成，通过标准输入输出交换 JSON，无需启动 Web 服务。导出时选择保存位置。

### 重新编译桌面版

在 Windows x64 上安装 .NET 8 SDK 或更高版本及官方 Python 3.12 x64，在项目根目录执行以下 PowerShell 命令。首次构建需访问 NuGet。建议使用干净的 Python 虚拟环境。

```powershell
python -m pip install -r requirements.txt
.\publish.ps1
```

脚本发布到 `dist/Scholarium`，打包当前 Python 环境中的所需依赖，再运行 `desktop/smoke.py`。该测试使用本地样例页面并核对导出的 Excel。

## 使用

1. 在“教师主页 URL”中粘贴地址，每行一个。
2. 如需调整参数，展开“高级设置”。
3. 点击“开始采集”，左侧显示运行日志与统计，右侧显示结果。
4. 在结果表中查看内容与邮箱，可按列复制或导出 Excel。

### 高级设置

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| 请求超时（秒） | 5 | 单次请求的超时时间 |
| 最大重试次数 | 3 | 遇到 5xx、超时等错误时的重试次数 |
| 最小延迟 / 最大延迟（秒） | 0.1 / 0.5 | 相邻请求之间的随机等待区间 |
| 最小内容长度 | 30 | 低于该长度的正文视为无有效简介 |
| 输出文件名 | teachers.xlsx | 导出文件的名称 |

## 结果说明

| 状态 | 含义 |
| --- | --- |
| 有内容 | 成功提取教师简介 |
| 主页无内容 | 未提取到有效简介，或页面内容主要是导航与公告 |
| 链接无效 | 请求失败、404 或超时 |

邮箱列显示“网页无邮箱”表示页面及附件中未找到邮箱。

Excel 包含三列：教师简介、邮箱、状态。

## 常见问题

- 大量“链接无效”：确认 URL 可公开访问且未限制访问频率；程序默认禁用系统代理。如需通过代理访问，可调整 `src/crawler.py` 中的 `trust_env` 设置。
- 独立窗口无法打开：确认系统版本符合要求，并检查是否已完整解压发布目录。

## 说明

采集请求间默认带随机延迟，请遵守目标站点的访问频率要求与 robots 协议。本项目仅用于学术信息整理，请勿用于未经授权的批量抓取。

## 电子宠物

![Stone Badge](https://stone.professorlee.work/api/stone/nyanpasu-louis/Scholarium)
