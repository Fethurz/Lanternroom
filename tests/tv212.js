// v2.12: writing styles per bot (and per chat), standing orders, and the Direct box (a mandatory order at the very end of the prompt)
const open = require("./base.js");
(async () => {
  const W = +(process.env.W || 390);
  const { b, pg, errs, calls } = await open({ width: W });
  const chk = (m, v) => console.log((v ? "PASS " : "FAIL ") + m);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  chk("version 2.12 or later", await pg.evaluate(() => { const v = VERSION.split(" ")[0].split(".").map(Number); return v[0] * 1e6 + v[1] * 1e3 + (v[2] || 0) >= 2012000; }));
  const r = await pg.evaluate(async () => {
    const out = {}; const sleep = ms => new Promise(r => setTimeout(r, ms));
    const idle = async () => { for (let i = 0; i < 80 && S.busy; i++) await sleep(100); await sleep(150); };
    const c = { ...blankChar("character"), id: "ws1", name: "Lula", description: "A streamer.", firstMessage: "*Lula waves.* \"Hi.\"" };
    S.chars.push(c); await saveChars();
    await openChat(c.id); await idle();
    const sysOf = () => buildPrompt(c, S.chat, S.chat.messages.length)[0].content;
    const lastUser = () => { const m = buildPrompt(c, S.chat, S.chat.messages.length); return m[m.length - 1].content; };
    out.plainSys = sysOf(); out.plainTail = lastUser();
    // a bot style
    c.wstyle = { styles: ["crude", "profane"], custom: "Always describe smells." }; await saveChars();
    out.sys = sysOf();
    S.chat.messages.push({ id: uid(), role: "user", content: "hello" });
    out.tail = lastUser();
    // chat override replaces the bot's style
    S.chat.wstyle = { on: true, styles: ["mommy"], custom: "" };
    out.sysOv = sysOf(); out.tailOv = lastUser();
    S.chat.wstyle.on = false; out.sysOff = sysOf();
    // standing orders
    S.chat.orders = [{ id: "o1", t: "Never end with a question.", on: true }, { id: "o2", t: "Use the word banana.", on: false }];
    out.sysOrd = sysOf(); out.tailOrd = lastUser();
    // the Direct box: send with a pending order
    S.chat.messages.pop(); S.chat.wstyle = null;
    S.chat.pendingDirect = "Be much more explicit, beat by beat."; drawDirect();
    out.chip = !$("directNow").hidden && /Be much more explicit/.test($("directNow").textContent);
    $("input").value = "go on";
    await send(); await idle();
    const um = S.chat.messages.find(m => m.role === "user");
    out.stored = um?.direct; out.cleared = !S.chat.pendingDirect && $("directNow").hidden;
    out.userHas = buildPrompt(c, S.chat, S.chat.messages.length - 1);
    out.promptLast = out.userHas[out.userHas.length - 1].content;
    // a later message: the old order is not repeated on the earlier message
    $("input").value = "and then?"; await send(); await idle();
    const p2 = buildPrompt(c, S.chat, S.chat.messages.length);
    const firstUser = p2.find(m => m.role === "user" && /go on/.test(m.content));
    out.oldHasOrder = /ORDER FROM/.test(firstUser?.content || "");
    out.newHasOrder = /ORDER FROM/.test(p2[p2.length - 1].content);
    // new version with an order
    const ai = S.chat.messages.length - 1;
    out.hasMenu = true;
    rerollWithOrder(ai); await sleep(300);
    out.dirSheet = !!$("dirT");
    $("dirT").value = "Make it much longer."; $("dirGo").click(); await idle();
    const um2 = [...S.chat.messages].reverse().find(m => m.role === "user");
    out.rerollOrder = um2?.direct;
    // the editor group
    leaveChat(); editChar(c); await sleep(300);
    out.chips = [...document.querySelectorAll("#cWStyle [data-ws]")].map(x => x.dataset.ws);
    document.querySelector('#cWStyle [data-ws="punchy"]').click();
    $("cSave").click(); await sleep(500);
    out.saved = (byId("ws1").wstyle || {}).styles;
    // Options buttons
    await openChat(c.id); await idle();
    $("btnMore").click(); await sleep(250);
    out.optBtns = !!$("oStyle") && !!$("oOrders");
    $("oStyle").click(); await sleep(250);
    out.styleSheet = /Writing style/.test($("sheetTitle")?.textContent || document.querySelector("#sheet h2")?.textContent || "") || !!$("wsOv");
    $("wsOv").click(); await sleep(250);
    out.override = S.chat.wstyle?.on === true && S.chat.wstyle.styles.includes("punchy");
    closeSheet(); await sleep(100);
    $("btnMore").click(); await sleep(250); $("oOrders").click(); await sleep(250);
    $("orAdd").click(); await sleep(100);
    const ta = document.querySelector("#orList [data-t]"); ta.value = "Always include smells."; ta.dispatchEvent(new Event("input", { bubbles: true })); await sleep(700);
    out.orderSaved = (S.chat.orders || []).some(o => o.t === "Always include smells.");
    closeSheet();
    // continue keeps the style tail
    const cp = buildPrompt(c, S.chat, S.chat.messages.length, true);
    out.contTail = cp[cp.length - 1].content;
    return out;
  });
  chk("no style, no style block", !/# Writing style/.test(r.plainSys) && !/STYLE CHECK/.test(r.plainTail));
  chk("the bot's style is in the system prompt", /# Writing style \(mandatory/.test(r.sys) && /anatomical/.test(r.sys) && /profane/i.test(r.sys) && /Always describe smells/.test(r.sys));
  chk("the style is repeated at the very end of the last message", /STYLE CHECK/.test(r.tail) && /Example of the standard/.test(r.tail) && /cock/.test(r.tail) && /Always describe smells/.test(r.tail) && r.tail.trim().endsWith("]"));
  chk("a chat override replaces the bot's style", /mommy/i.test(r.sysOv) && !/anatomical/.test(r.sysOv) && /doting/.test(r.tailOv));
  chk("override off goes back to the bot", /anatomical/.test(r.sysOff));
  chk("standing orders in the system prompt and at the end, paused ones left out", /# Standing orders/.test(r.sysOrd) && /Never end with a question/.test(r.sysOrd) && !/banana/.test(r.sysOrd) && /STANDING ORDERS from .*\(1\) Never end with a question/.test(r.tailOrd));
  chk("the Direct chip shows the order", r.chip);
  chk("sending stores the order on your message and clears the chip", r.stored === "Be much more explicit, beat by beat." && r.cleared);
  chk("the order is the last thing in the prompt", /\[ORDER FROM .*MANDATORY.*Be much more explicit, beat by beat\.\]$/s.test(r.promptLast.trim()));
  chk("older orders aren't repeated on later messages", !r.oldHasOrder && !r.newHasOrder);
  chk("New version with an order opens the box and attaches it", r.dirSheet && r.rerollOrder === "Make it much longer.");
  chk(`the editor lists the styles (${r.chips})`, r.chips.length === 7 && r.chips.includes("friend") && r.chips.includes("mommy"));
  chk(`the editor saves the picked style (${r.saved})`, Array.isArray(r.saved) && r.saved.includes("punchy") && r.saved.includes("crude"));
  chk("Options has Writing style and Standing orders", r.optBtns && r.styleSheet);
  chk("a per-chat override starts from the bot's style", r.override);
  chk("a standing order added in the window is saved", r.orderSaved);
  chk("Continue keeps the style reminder", /STYLE CHECK/.test(r.contTail));
  // the temperature cap: the real request is lower while a style is on, and untouched without one
  const t1 = await pg.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const idle = async () => { for (let i = 0; i < 80 && S.busy; i++) await sleep(100); await sleep(150); };
    leaveChat();
    const plain = { ...blankChar("character"), id: "tp1", name: "Plain", description: "x", firstMessage: "*Hi.*" };
    S.chars.push(plain); await saveChars(); await openChat(plain.id); await idle();
    $("input").value = "plain one"; await send(); await idle();
    leaveChat();
    const c = byId("ws1"); await openChat(c.id); await idle();
    $("input").value = "styled one"; await send(); await idle();
    return { cap: S.settings.steerTemp, temp: S.settings.temperature };
  });
  const streams = calls.filter(x => x.stream);
  const lastTwo = streams.slice(-2);
  chk(`the cap is on by default (${t1.cap})`, t1.cap === 1.1 && t1.temp === 1.65);
  chk(`no style, your usual temperature (${lastTwo[0]?.temperature})`, lastTwo[0]?.temperature === 1.65);
  chk(`a style lowers the temperature (${lastTwo[1]?.temperature})`, lastTwo[1]?.temperature === 1.1);
  await pg.evaluate(async () => { S.settings.steerTemp = 0; await saveSettings(); });
  await pg.evaluate(async () => { $("input").value = "again"; await send(); for (let i = 0; i < 80 && S.busy; i++) await new Promise(r => setTimeout(r, 100)); });
  chk("0 turns the cap off", calls.filter(x => x.stream).at(-1)?.temperature === 1.65);
  chk("no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""), !errs.length);
  await b.close();
})();
