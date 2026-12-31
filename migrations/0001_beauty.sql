-- This public demo snapshot is inserted once. Redeployment preserves edits.
CREATE TABLE IF NOT EXISTS beauty_store (
 id INTEGER PRIMARY KEY CHECK(id=1),
 rev TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS beauty_images (
 path TEXT PRIMARY KEY NOT NULL,
 jpeg TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS beauty_sessions (
 lookup TEXT PRIMARY KEY NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS beauty_session_expiry ON beauty_sessions(expires);
CREATE TABLE IF NOT EXISTS beauty_limits (
 bucket TEXT PRIMARY KEY NOT NULL,
 attempts INTEGER NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS beauty_limit_expiry ON beauty_limits(expires);

INSERT OR IGNORE INTO beauty_store (id,rev,payload) VALUES (1, '29dd44bf-e5e4-4723-b045-a120a8fdaee4', '{"key":"mybeauty-facial-welcome-v3","words":{"brand":"M.Y.BEAUTY","title":"M.Y.BEAUTY ｜ 面部護理及身心放鬆","home":"首頁","wa":"WhatsApp 預約","copyright":"© M.Y.BEAUTY　·　Demo 示範療程及價目","back":"回到頂部","eyebrow":"FACIAL & WELLNESS","hero":"喚醒肌膚自然光采","sub":"深層淨膚、冰感補水、玉石刮痧，三選一。","book":"預約試做","see":"探索療程","services":"精選療程","servicesEn":"OUR TREATMENTS","all":"全部療程","price":"試做價","unknown":"時長請查詢","details":"查看詳情","ask":"WhatsApp 預約","reminder":"時段、優惠及療程安排以店方回覆為準。","promo":"新客優惠","promoEn":"NEW CLIENT OFFERS","gift0":"眼周呵護","deal0":"送保濕眼膜","gift1":"雙手滋養","deal1":"送柔潤手膜","gift2":"頭部放鬆","deal2":"送 10 分鐘按摩","gift3":"下次到店","deal3":"送 HK$100 券","perk":"查詢新客禮遇（可選）","terms":"首次預約面部護理可任選一項禮遇，每人限享一次。HK$100 禮券只限下次到店使用。","inquire":"查詢新客優惠","faq":"常見問題","faqEn":"BEFORE YOUR VISIT","q0":"第一次做面部護理，應該怎樣選？","a0":"想集中清潔鼻翼和額頭，可選「青瓷・淨透泥膜」。洗臉後容易繃緊，可試「玫瑰・花露水凝」。喜歡按摩的話，「青玉・輪廓輕撫」和「暖石・芳香舒顏」分別提供清涼與溫熱的觸感。預約時請告訴美容師你的膚況及過敏史。","q1":"「花漾・雙享護理」可以怎樣配搭？","a1":"在 A 組和 B 組各選一項。例如，先做「水漾柔光」深層保濕，再配搭「明眸舒緩」眼周撥筋。實際所需時間請於預約前向美容師確認。","q2":"怎樣確認預約時間？","a2":"選好療程後，按 WhatsApp 預約，加入心儀日期及時間再送出訊息。收到店方回覆確認後，預約便完成。","contact":"聯絡我們","phone":"","heading":"為自己留一點時間","contactText":"想了解療程或查詢可預約時段？歡迎直接聯絡我們。","waBottom":"WhatsApp 聯絡我們","greeting":"你好，想了解 M.Y.BEAUTY 的療程及可預約時段。","request":"你好，我想預約以下療程。","giftMsg":"你好，想查詢新客優惠的詳情、有效期及適用條款。"},"cover":"/assets/cover.webp","coverChanged":false,"types":["面部護理","組合療程","放鬆減壓"],"items":[{"id":"t0","name":"晨露・水光美肌","badge":"面部護理 3 選 1","type":"面部護理","desc":"鼻翼容易出油，還是兩頰有點乾？按今天的膚況，選擇深層淨膚、冰感補水或玉石刮痧。","price":380,"time":90,"perk":true,"hidden":false,"image":"/assets/t0.webp","a":["毛孔淨透・深層清潔","冰露水潤・舒緩補水","玉石輕撫・面部刮痧"],"b":[]},{"id":"t4","name":"玫瑰・花露水凝","badge":"補水保濕","type":"面部護理","desc":"先輕拍保濕精華，再敷上帶淡淡玫瑰香的水凝面膜。適合長時間待在冷氣房、洗臉後常覺繃緊的你。","price":398,"time":60,"perk":true,"hidden":false,"image":"/assets/t4.webp","a":[],"b":[]},{"id":"t5","name":"青玉・輪廓輕撫","badge":"玉石按摩","type":"面部護理","desc":"以面部按摩油打底，沿下顎線、雙頰至太陽穴輕推玉石刮痧板。喜歡輕柔或稍有力度，都可按喜好調整。","price":468,"time":75,"perk":true,"hidden":false,"image":"/assets/t5.webp","a":[],"b":[]},{"id":"t6","name":"琥珀・柔光精華","badge":"滋養亮肌","type":"面部護理","desc":"潔面後逐層塗上滋潤精華，配合指腹輕按，再以柔潤面霜收尾。特別照顧容易乾燥的兩頰和嘴角。","price":528,"time":80,"perk":true,"hidden":false,"image":"/assets/t6.webp","a":[],"b":[]},{"id":"t1","name":"花漾・雙享護理","badge":"A + B 自選配搭","type":"組合療程","desc":"先挑一款面部護理，再配搭眼周、面部或頭部按摩。喜歡淡淡花香的話，試試香薰精油護理配頭部按摩。","price":780,"time":0,"perk":true,"hidden":false,"image":"/assets/t1.webp","a":["花香漫浴・精油面部護理","水漾柔光・深層保濕","絲絨柔膚・滋養面膜"],"b":["明眸舒緩・眼周撥筋","輕柔輪廓・面部撥筋","雲端小憩・頭部按摩"]},{"id":"t3","name":"青瓷・淨透泥膜","badge":"分區清潔","type":"面部護理","desc":"額頭容易出油，兩頰卻偏乾？美容師會在鼻翼與額頭薄敷礦物泥膜，兩頰則以保濕面膜輕敷。","price":328,"time":50,"perk":true,"hidden":false,"image":"/assets/t3.webp","a":[],"b":[]},{"id":"t7","name":"冰泉・沁涼醒肌","badge":"清涼舒緩","type":"面部護理","desc":"清爽啫喱配上冰感按摩球，從雙頰輕滾至額頭，再敷上補水面膜。喜歡清涼觸感的你，午休也能來一趟。","price":358,"time":45,"perk":true,"hidden":false,"image":"/assets/t7.webp","a":[],"b":[]},{"id":"t8","name":"暖石・芳香舒顏","badge":"面部及肩頸","type":"面部護理","desc":"溫熱小石沿雙頰和下顎輕滑，再以香薰油按摩肩頸。敷面膜時閉目休息，為忙碌的一天畫上句號。","price":598,"time":90,"perk":true,"hidden":false,"image":"/assets/t8.webp","a":[],"b":[]},{"id":"t2","name":"暮光・舒壓小憩","badge":"舒壓護理 3 選 1","type":"放鬆減壓","desc":"給自己半小時，暫時放下手機。閉上眼享受頭部按摩，也可選擇腹部保養或經絡儀器護理。","price":238,"time":30,"perk":false,"hidden":false,"image":"/assets/t2.webp","a":["輕盈舒展・經絡儀器護理","雲端小憩・頭部按摩","暖心時刻・腹部保養"],"b":[]}],"featured":"t0"}');
