# cheese.com 素材清单

## 界面插画

两张插画用于旧版界面，由内置 imagegen 生成。简洁版不再加载它们。以下是原始路径和生成提示词。

### 双马插画 · [src/media/knights.webp](./knights.webp)

540 × 360 像素，透明背景，用于对局信息栏。

> Use case: stylized-concept. Make a single beautiful, tactile, polished, small 3D mascot illustration asset for a high-end playful chess game. Transparent background cutout. Landscape format 3:2. TWO sculpted Staunton chess knight playing pieces, complete including their classic turned round bases, in a close pair facing inward in profile. The left one is smooth warm off-white ivory, turned slightly toward the viewer facing right, a bit behind. The right one is slightly taller and made of saturated bright golden yellow Swiss cheese with a handful of distinctive smooth dimples and round Swiss cheese holes of varying sizes on its surface, turned toward the left. Their noses nearly touch, bases slightly overlap. They read as unmistakable chunky carved horse-head chess pieces at 96 pixels. NO actual living horses. Subtly stylized, minimalist forms, carved mane ridges, substantial bold silhouettes, elegant, toy-like, softly rounded edges, velvety matte satin material and ambient occlusion. Warm key light upper left, creamy highlights, gentle warmer orange shadows, sharp edges. Similar care and polish as a premium app icon. Object pair centered, filling the whole frame with a little safety margin, both bases fully visible. Just these two chess pieces, no floor, no platform, no other objects, no cast shadows extending past the objects, no words, no background, no particles. Isolated on transparent.

### 黑白双方头像 · [src/media/players.webp](./players.webp)

384 × 192 像素，左侧为黑方，右侧为白方。

> Use case: stylized-concept. TWO elegant matching 3D cartoon mouse portraits as square chess player avatar icons. EXACT horizontal 2:1 layout, two SQUARE tiles touching edge-to-edge, no gap, no frames, no borders, no lettering. Split at 50% width. The left half is a cute, confident little charcoal-gray mouse against a softly shaded periwinkle blue background, head turned a little bit to the right, wearing a plain dark navy T shirt. The right half is a cute, confident little ivory-white mouse against a softly shaded solid golden yellow background turned a little bit to the left, wearing a golden yellow t-shirt. Each a close up front three-quarter portrait of a toy mouse with a big round head, perfectly round ears with soft peach pink inner ears, cute small pink button nose, chubby muzzle, two bright shiny black dot eyes and a friendly little smile. Big head fills the center of each tile with barely any chest. Ears completely inside the frame. Minimal, very tactile matte soft vinyl and velvety surface, superb 3D render, soft studio lighting upper left, high-end original mobile app icon illustration, each has a clear readable silhouette at extremely small sizes, charming character design, sophisticated and simple. Colored backgrounds are plain full-bleed flat with extremely subtle shading. No text, no letters, no chess pieces, no cheese, no hats or accessories, no clutter.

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
