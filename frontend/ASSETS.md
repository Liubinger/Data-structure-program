# 剧情素材交接清单

基础版 `/` 只需要水果、界面图标和页面代码。两个剧情入口会使用下表的本地图片与配音。B、C 不需要下载模型，也不需要实现语音接口。

**使用范围待核实。** 剧情用于非营利学习交流。以下是文件来源记录，未附角色图像、原始录音、音色模型或合成配音的再分发许可。请 D 在公开发布前逐项确认允许的用途、署名和传播范围，或改用获准素材。教室照片和部分音效的 CC0 声明仅覆盖各自标明的文件。

## 人物与文件

图片均在 [assets/cast](assets/cast/)。语音以 [audio/voices/manifest.json](audio/voices/manifest.json) 为准，按角色 ID → 事件或台词 → 文件路径查找，路径相对于 `audio/voices/`。下表统计可播放文件，不代表已核实授权的数量。

| 角色与 ID | 图片文件 | 已知图片来源 | 配音条数 |
| --- | --- | --- | ---: |
| 千早爱音 `anon` | `anon.png`、`anon-full.png`、`anon-alt-full.png` | 校服视频，含换装 | 68 |
| 高松灯 `tomori` | `tomori.png`、`tomori-full.png`、`tomori-alt-full.png` | 校服视频，含换装 | 66 |
| 椎名立希 `taki` | `taki.png`、`taki-full.png` | 校服视频 | 64 |
| 长崎素世 `soyo` | `soyo.png`、`soyo-full.png` | 校服视频 | 63 |
| 要乐奈 `rana` | `rana.png`、`rana-full.png` | 校服视频 | 61 |
| 永雏塔菲 `taffy` | `taffy.png`、`taffy-laugh.webp` | 护目镜头像与笑脸截图 | 73 |
| 丰川祥子 `sakiko` | `sakiko.svg` 的 `#face`、`#full` 两个视图 | 蓝底证件照素材包 | 65 |
| 爱音玩偶 `anon_doll` | `anon-plush.png` | 玩偶截图 | 60 |

- 共 16 个图片文件、520 条配音。校服视频出处与教室照片见 [背景来源](assets/backgrounds/CREDITS.md)。角色画面由项目开发时提供的素材处理而来。图片可用性与原作的公开传播许可需分别核实。
- 角色音频包含本地录音及合成处理结果，现有索引未逐条记录原始录音、模型出处与使用许可。详见 [声音来源](audio/README.md)。请勿把模型、训练数据、原始视频或私有下载链接提交到仓库。
- 音效、配乐与角色语音分开管理。字体及其许可证见 [字体说明](assets/fonts/README.md)。
- 本版已移出未被索引的旧角色音频目录与三张未使用的头像。保留两张换装半身图和旧存档 ID 迁移逻辑。普通提交不会清除历史版本。

## 替换后检查

保持对应的角色 ID、图片路径和语音事件键。路径改名时同步修改 [chapters.js](chapters.js)、[characters.js](characters.js) 或语音索引。执行 `node --test frontend/*.test.mjs` 检查引用，再到 Mock剧情版的「角色房间」「语音鉴赏」检查换装、头像和试听。
