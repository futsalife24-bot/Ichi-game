# おさそいの住民と話す

2026-12-13。本人がスマートフォンで縦横の切り替えを確認した際、第二島の奥にいる羊と話しにくく、ふきだしを押した後の移動も子どもには分かりにくいと報告。検証後の同じURLへの公開は本人承認済み。今回の範囲は住民を呼ぶ操作とその検証。独立監査は追加していない。

## なにが起きていたか

以前の「こっちだよ」は遠くでは押せず、指の下の地面に移動の指示が届いた。横画面でふきだしを押すと羊の向こうに歩き、縦に戻すとふきだしが主人公を隠す場面を再現した。

- 共通の８島で、おさそい中は動物、頭上の「👆 はなす」、縦の下部または横の左側の動物ボタンで同じ会話へ進む。羊の顔が見えるように向きと大きさを調整した。
- ふきだしの先が住民を指せる位置だけに表示する。主人公やボタンに重なるとき、画面外にいるときは手元のボタンを使える。
- 遠い場合は足あとと「いくよ」を出し、主人公が木や建物を避けて歩く。会話できる距離は従来の2.5以内。自分の操作で通りかかっても会話は開かない。
- 地面を押す、スティックやキーで動く、ほかの画面を開く、中断すると案内歩行が止まる。持ち替えだけでは歩行を継続する。「あそぶ」「じゆうに あるきたい」は本人が選ぶ。出題、記録形式、呼びかけの頻度、断った後の扱い、音声素材は変更していない。

## 検証と再現

1. リポジトリ直下で `node tools/serve.mjs` を実行する。表示されたURLに `?dev=second&month=4` を付けて第二島を開く。検査用の一時データを使う。
2. 縦でふきだしを１回押す。別の回に横で羊を直接押して歩行中に縦へ回転する。それぞれ会話を確認し、自由歩行と遊び選択の両方を試す。大樹の先の浜辺まで歩き、羊が見えない場所で下の羊を１回押して到着を確認する。いずれもブラウザーで確認済み。
3. `tools/island-ui-review.html` の切り欠き再現を有効にし、「全島を縦横8サイズで確認」を実行する。第二〜第八島は到着地点からボタンで住民へ歩き、会話の距離と返事前の記録を照合する。第一島は収集・配達・探索・中断を含む。計360画面で44ピクセル未満、重なり、はみ出しなどの検出０件。
4. `node --import ./tools/register.mjs --test --test-concurrency=2 tools/*.test.mjs` は479件成功。うち `tools/concept-walk.test.mjs` はゲームの地形、障害物と主人公で８島の到着地点と第二島の６地点から移動を検証。`tools/learning-invitation-main.test.mjs` は３つの入口、再タップ、行き先変更、スティック、中断、手動接近、表示の退避、返事前の記録を確認する。
5. 第二島は追加で４間隔の格子を２通りと、木の周囲を８方向から試した。最初に橋の手すりと木のそばで３件停止。角の余裕、最初の一歩の候補、通過済みの経由点を修正した。最終版ではゲームの歩行処理を使った683件すべてで到着し、学校への誤入場も０件。元の失敗箇所は通常のテストに追加した。
6. `node tools/island-content-docs.mjs --check`、`node tools/pack-concept-islands.mjs --check`、`node --import ./tools/register.mjs tools/finalize-voice.mjs --check` 成功。既存音声843件。公開後は `node tools/verify-pages.mjs <公開版の40桁の識別子>` で照合する。

実機で本人が確認したのは前回の縦横対応。今回の変更後の実機、お子さん自身での遊びやすさ、すべての地点や端末での到達性は未確認。

## 公開結果

[作業版 58e8aac](https://github.com/futsalife24-bot/Ichi-game/commit/58e8aacd75bf72c272abaeb919c57b9af7645b26) の[検査](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49115647802)と[変更申請 #46](https://github.com/futsalife24-bot/Ichi-game/pull/46) の[検査](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49115686193)が成功。本人承認に基づき [main の 3f1f233](https://github.com/futsalife24-bot/Ichi-game/commit/3f1f233e7b4d734605ce16c7af4ac5dcef1105e3) に反映。公開版と検証した作業版は全ファイルが一致した。公開版の[検査](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49115859646)と[Pages 配信](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49115859692)が成功。 音声 `voice/gemini/4f1e0320.mp3` の初回取得のみ503。再取得で200となり975件すべて原本と一致した。

[公開サイト](https://futsalife24-bot.github.io/Ichi-game/) の一時データで、縦で羊に触れた後に横へ回転して返事、横で頭上のボタンから遊びの選択、羊が画面外にいるときに操作列から歩いて到着するところを確認した。

## 声と一緒に出る呼びかけ

上記の確認時、声と一緒に出る「いっしょに あそぼう！」を触ると、その下の地面を目指し、第二島で羊から離れて森の奥に進む状況を再現した。この呼びかけも同じ会話へつなぐ。`0748afc` で公開版と同一内容の作業履歴をつなぎ、以下を追加した。

- `src/learning-invitation.js` から、住民の誘いだけに会話操作と中断の通知を渡す。`src/ui.js` と `src/learning-invitation.css` で、動物の絵と文をひとつのボタンにし、別の字幕や中断後には残さない。`sw.js` でオフライン用の版も更新する。
- `tools/learning-invitation-main.test.mjs` で字幕の切り替えと歩行を検証。`tools/island-ui-review.html` では操作できる字幕をボタンとして測り、外枠との二重計上を避ける。
- 一時データの起動直後、声と一緒に出る呼びかけを１回押す。320×568と568×320で羊へ歩き、到着して会話が開くところまで確認。音声の変更や新規生成はない。

## 呼びかけを含む最終公開

[作業版 4f2b2bd](https://github.com/futsalife24-bot/Ichi-game/commit/4f2b2bde72b1275a9abc6072700aaa8572bf2bd1) の[検査](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49117136946)、[変更申請 #47](https://github.com/futsalife24-bot/Ichi-game/pull/47) の[検査](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49117165350)に成功。同じ案内と会話操作の公開承認の範囲で [main の 4ff85c5](https://github.com/futsalife24-bot/Ichi-game/commit/4ff85c5d97c5668ebeb5fa2f5b9a37f8f47f6771) に反映し、作業版と全ファイルが一致した。公開版の[検査](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49117327386)と[Pages 配信](https://github.com/futsalife24-bot/Ichi-game/actions/runs/49117327423)が成功。

- 追加修正後の自動テスト480件、音声843件の出荷検査に成功。切り欠きを含む８サイズで再度360画面を検査し、指摘０件。
- [公開ゲーム](https://futsalife24-bot.github.io/Ichi-game/) の第二島で、森の奥へ移動していた位置を同じ844×390で押し、上の白い「いっしょに あそぼう！」から歩いて返事の画面が出ることを確認。375×667で字幕が消えた後に頭上の黄色い「はなす」を押し、途中で667×375に持ち替え、遊びの候補を表示できた。羊そのものに触れて会話することも確認。２つの返事を試した。
- 島の奥へ歩くと木の葉が一時的に主人公を隠す場所がある。別の地面を押して案内を止めてから、反対側の浜辺で操作列に残る羊ボタンを押し、追加操作なしで会話が開いた。画面の操作は継続できた。地形、樹木とカメラは今回変更していない。
- 一時データでの公開版確認中、ブラウザーの警告とエラーは０件。`node tools/verify-pages.mjs 4ff85c5d97c5668ebeb5fa2f5b9a37f8f47f6771` で[配信975件](resident-talk-release-check.json)を照合し、音声843件を含む全件が初回の取得で200、内容が公開原本と一致。
- 公開後に作業ブランチだけへ保存する差分はこの記録、照合結果と `PROJECT.md`。本人のスマートフォンでは前回の縦横切り替えを確認済み。今回の実機とお子さんによる確認は未実施。実際に遊ぶときの確認点は、絵を見て自分で話しかけられるかと、木の下でも手元の案内に気づけるか。

## 作業範囲

[Ichi-game](https://github.com/futsalife24-bot/Ichi-game) の [作業ブランチ](https://github.com/futsalife24-bot/Ichi-game/tree/codex/island-ui-lightweight-polish)、`D:/Archive/Codex/2026-10-03/codex-ichi-game-futsalife24-bot-ichi/work/Ichi-game`。開始版 `5debb1c9528b4516782694ff7cb5ac903e8b164c`。公開前の main `c6a6c02e9022e71183d63896a121480f8dc95ac0` と前回の作業版 `fa04d51` は全ファイルが一致し、`2517731` で内容を変えず履歴をつないだ。

`src/main.js` は操作と表示、`src/learning-invitation-world.js` は歩行と住民の向き、`src/learning-invitation.js` と２つのスタイルシートは案内と会話、`sw.js` はオフライン更新、`tools` の３ファイルは上記の検査を担当する。既存の指示書の差分と未追跡の資料は対象外。主担当の実行モデル識別子と推論設定は未確認。
