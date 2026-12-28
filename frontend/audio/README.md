# Link Link 声音资源

游戏本地加载 after-school.mp3、effects.wav、effects.json。首次点击或按键后开始播放，设置保存在浏览器 localStorage 的 link.volume 中。角色配音通过 voices/manifest.json 索引，当前含八名角色共 520 条本地音频。角色录音和合成配音不适用下文的 Kenney 授权，公开分发前请单独核对授权。模型、训练集与参考录音不随前端提交。

丰川祥子（sakiko）使用本机 GPT-SoVITS 白版模型及月之森参考音频合成 60 条中文台词。当前索引共收录祥子 65 条音频。已移出不再使用的旧角色音频和清单。各角色的文件范围见[素材交接清单](../ASSETS.md)。

## 来源与处理

以下三个音效包由 Kenney 发布，素材页均标明 Creative Commons Zero 1.0。取自各包官网音频预览中的独立声音片段，做了裁切、移调、包络、响度平衡及叠加。

- [Interface Sounds](https://kenney.nl/assets/interface-sounds) 用于界面、轻提示、电子扫描等。
- [Impact Sounds](https://kenney.nl/assets/impact-sounds) 用于木质触击、鼓点、清脆共鸣等。
- [RPG Audio](https://kenney.nl/assets/rpg-audio) 用于翻页、滑动和结算等。
- [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

背景音乐《放课后》由 OpenAI Sound 为本游戏生成，48 秒无演唱器乐，剪辑时在首尾加入极短淡变。上面的 CC0 说明仅针对 Kenney 的素材。

## 音效索引

effects.json 按名字记录 [起始采样点, 采样长度]，以 32000 Hz 为基准，单声道 PCM16。音效合集共 81 条，含 16 条角色技能专用音效，部分是预留给未来事件的备选音效。技能音效键为角色 ID 加 _active 或 _ultimate。
