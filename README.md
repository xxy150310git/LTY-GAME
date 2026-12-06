# 锦依卫特训

洛天依同人小游戏 —— 五间训练室，20 首曲目，100 颗星。

纯静态单页应用，零依赖零构建，双击 `index.html` 即可运行。

## 五个入口

| 入口 | 玩法 |
|---|---|
| ① 闻声识曲 | 看词 / 听曲，猜是哪一首 |
| ② 歌词接句 | 接下句、填词、错词抓捕 |
| ③ 应援打call | 四轨音游，D F J K，两档难度 |
| ④ 歌词复原 | 六行乱序，点两句交换 |
| ⑤ 安可场 | 一条命连打三段，3 颗心 |

## 技术

- **无音频文件**：旋律与音效全部由 Web Audio 实时合成
- **无框架**：原生 JS，按模块拆分为独立文件
- **本地存档**：localStorage，键名 `jyw_save_v1`
- **云端存档**：Supabase（可选，未配置时自动降级为纯本地）

## 目录

```
index.html
css/style.css
js/
  config.js     运行配置（Supabase 地址与 key）
  data.js       20 首曲目与题库
  melody.js     示意旋律（简谱文本）
  audio.js      Web Audio 合成引擎
  save.js       本地存档
  cloud.js      云同步
  picker.js     曲目选择器
  quiz.js       ①② 答题引擎
  order.js      ④ 歌词复原
  rhythm.js     ③ 音游
  encore.js     ⑤ 安可场
  settings.js   设置
  guide.js      首访引导
  rank.js       排行榜
  main.js       路由与主控
supabase/schema.sql   数据库建表脚本
docs/design-plan.md   设计与交付记录
```

## 本地运行

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080
```

直接双击 `index.html` 也能跑，但 `file://` 协议下云端同步可能被浏览器拦截，建议起本地服务。

## 云同步（可选）

1. 在 Supabase 新建项目
2. 在 SQL Editor 执行 `supabase/schema.sql`
3. 把项目 URL 与 publishable key 填入 `js/config.js`

留空则自动纯本地运行，不影响任何玩法。

## 版权

同人作品，与版权方无关。不使用任何官方音频、立绘或素材；歌词均为少量片段引用，著作权属原权利人。旋律为依调式人工编写的示意转录，非原曲转录。
