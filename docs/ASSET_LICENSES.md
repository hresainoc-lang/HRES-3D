# 素材授權

| 素材 | 來源 | 授權 | 可否公開 |
|---|---|---|---|
| `vendor/`（three.js r188） | three.js | MIT，`vendor/LICENSE` | 可 |
| 材質紋理、植物、天空、車、建築模型 | 程式在載入時產生，沒有外部檔案 | 本專案 | 可 |
| 川堂彩繪 | 依現場照片的配色重新畫的示意 | 原作者權利待確認 | 待確認 |
| 校徽、校名 | 依學校識別重繪 | 學校所有 | 由學校決定 |
| `assets/world-map.jpg` | 現場照片裁切拉正的世界地圖海報 | **未確認** | **暫不附** |
| `assets/ai-mural.jpg`、`assets/ai-sign.jpg` | AI 中心的牆面與海報 | **未確認** | **暫不附** |
| `docs/campus-layout-check.png` | 底圖是 Google 衛星影像 | Google 條款，不可任意散布 | **不可** |
| `docs/compare/*.jpg` | 本專案的模型畫面 | 本專案；部分畫面看得到上列海報 | 海報授權確認後才可 |

## 只拿來參考，沒有放進專案

- 國土測繪中心正射影像：用來量位置與顏色。成果頁面若要提到，請寫「參考內政部國土測繪中心正射影像」。
- OpenStreetMap（© OpenStreetMap 貢獻者，ODbL）：只用來比對，沒有匯入圖形。
- 學校官網與媒體照片：只看材質與配置。照片裡有學生，沒有下載進專案。

## 公開前

`bash tools/release.sh` 會產生 `release/`，不含上面標示「暫不附」與「不可」的檔案。**注意：GitHub 專案本身目前是公開的，那些檔案已經在裡面**，見 TEACHER_VERIFICATION.md。
