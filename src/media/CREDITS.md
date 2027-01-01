# cheese.com 素材清单

## 棋子与站标

棋盘与图鉴共用 [Pieces.tsx](../Pieces.tsx) 中绘制的六种 SVG 棋子。站标使用 [cheese.svg](../cheese.svg)。

## 落子音效

使用 Sound 生成木棋碰撞和玻璃轻响的原始音效。剪辑后做了滤波、分层混合、音量平衡与淡入淡出，保存为 32 kHz 单声道 PCM WAV。游戏内的播放和混音逻辑位于 [audio.ts](../audio.ts)。

| 文件 | 使用场景 |
| --- | --- |
| `light.wav`、`step.wav`、`heavy.wav` | 三种轻重不同的木质落子声，普通走子按顺序轮换，易位时分两次播放 |
| `strike.wav`、`take.wav` | 两种短促的吃子碰撞声 |
| `glint.wav`、`glass.wav` | 发动技能、升变、将军和终局提示 |

## 字体

- [nunito.woff2](./nunito.woff2) 使用 Nunito 可变字体的拉丁字母和数字，见 [Nunito 许可](./OFL-nunito.txt)。
- [han.woff2](./han.woff2) 从 Noto Sans SC 可变字体按项目用字提取，见 [Noto Sans SC 许可](./OFL-noto.txt)。未收录的字符会使用系统字体。

两款字体均来自 Fontsource，许可文本也随离线文件一起打包。
