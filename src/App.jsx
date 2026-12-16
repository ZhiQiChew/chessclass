import React, { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { hasSupabase, supabase } from "./supabase";

const START_FEN = new Chess().fen();
const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const makeKey = () => {
  const k = "chessclass_student_key";
  let value = localStorage.getItem(k);
  if (!value) { value = crypto.randomUUID(); localStorage.setItem(k, value); }
  return value;
};

function parsePosition(text) {
  const raw = text.trim();
  if (!raw) throw new Error("Paste a FEN, PGN, or Lichess URL first.");
  if (raw.includes("lichess.org/")) return { kind: "url", value: raw };
  const game = new Chess();
  try {
    if (raw.includes("[" ) || raw.includes("1.")) {
      game.loadPgn(raw);
      return { kind: "position", fen: game.fen(), pgn: game.pgn() };
    }
  } catch {}
  try {
    game.load(raw);
    return { kind: "position", fen: game.fen(), pgn: "" };
  } catch {
    throw new Error("That position could not be read. Check the FEN or PGN format.");
  }
}

async function importLichess(url) {
  const clean = url.trim();
  const study = clean.match(/lichess\.org\/study\/([A-Za-z0-9]{8,12})/);
  const game = clean.match(/lichess\.org\/([A-Za-z0-9]{8,12})(?:\/[A-Za-z0-9]+)?/);
  let endpoint = "";
  if (study) endpoint = `https://lichess.org/api/study/${study[1]}.pgn`;
  else if (game) endpoint = `https://lichess.org/game/export/${game[1]}?clocks=false&evals=false`;
  else throw new Error("This Lichess link is not recognised. Try a public game or study link.");
  const response = await fetch(endpoint, { headers: { Accept: "application/x-chess-pgn" } });
  if (!response.ok) throw new Error("Lichess could not provide this game or study. Check that it is public.");
  const pgn = await response.text();
  const chess = new Chess();
  chess.loadPgn(pgn);
  return { fen: chess.fen(), pgn };
}

function Board({ fen, onMove, orientation = "white", disabled = false }) {
  const options = {
    position: fen,
    boardOrientation: orientation,
    allowDragging: !disabled,
    onPieceDrop: ({ sourceSquare, targetSquare }) => {
      if (!targetSquare || disabled) return false;
      return onMove(sourceSquare, targetSquare);
    },
    boardStyle: { borderRadius: "10px", overflow: "hidden" },
    squareStyles: {}
  };
  return <div className="board"><Chessboard options={options} /></div>;
}

export default function App() {
  const params = new URLSearchParams(location.search);
  const initialRoom = params.get("room") || "";
  const [page, setPage] = useState(initialRoom ? "student" : "teacher");
  const [roomCode, setRoomCode] = useState(initialRoom);
  const [title, setTitle] = useState("Chess exercise");
  const [positionInput, setPositionInput] = useState("");
  const [startFen, setStartFen] = useState(START_FEN);
  const [startPgn, setStartPgn] = useState("");
  const [studentName, setStudentName] = useState("");
  const [boards, setBoards] = useState([]);
  const [myBoard, setMyBoard] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const studentKey = useMemo(makeKey, []);

  useEffect(() => {
    if (!roomCode || !hasSupabase || page !== "teacher") return;
    loadBoards(roomCode);
    const channel = supabase.channel(`teacher-${roomCode}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "student_boards", filter: `session_code=eq.${roomCode}` }, () => loadBoards(roomCode))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [roomCode, page]);

  useEffect(() => {
    if (!roomCode || !hasSupabase || page !== "student") return;
    joinExistingBoard();
  }, [roomCode, page]);

  async function loadBoards(code = roomCode) {
    const { data, error } = await supabase.from("student_boards").select("*").eq("session_code", code).order("updated_at", { ascending: true });
    if (!error) setBoards(data || []);
  }

  async function createSession() {
    setBusy(true); setMessage("");
    try {
      if (!hasSupabase) throw new Error("Connect Supabase first. Follow the setup guide in README.md.");
      const code = makeCode();
      const { error } = await supabase.from("chess_sessions").insert({ code, title, start_fen: startFen });
      if (error) throw error;
      setRoomCode(code);
      history.replaceState({}, "", `?room=${code}`);
      setPage("teacher");
      setMessage(`Session ${code} created. Share the student link.`);
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }

  async function importPosition() {
    setBusy(true); setMessage("");
    try {
      const parsed = parsePosition(positionInput);
      let result = parsed;
      if (parsed.kind === "url") result = await importLichess(parsed.value);
      setStartFen(result.fen);
      setStartPgn(result.pgn || "");
      setMessage("Position imported. Create a session when you are ready.");
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }

  async function joinExistingBoard() {
    if (!hasSupabase) return;
    const { data: session, error: sessionError } = await supabase.from("chess_sessions").select("*").eq("code", roomCode.toUpperCase()).maybeSingle();
    if (sessionError || !session) { setMessage("Session not found. Check the room code."); return; }
    setTitle(session.title);
    const { data } = await supabase.from("student_boards").select("*").eq("session_code", roomCode.toUpperCase()).eq("student_key", studentKey).maybeSingle();
    if (data) { setMyBoard(data); return; }
  }

  async function joinRoom() {
    setBusy(true); setMessage("");
    try {
      if (!hasSupabase) throw new Error("The classroom server is not connected yet.");
      const code = roomCode.trim().toUpperCase();
      const { data: session, error } = await supabase.from("chess_sessions").select("*").eq("code", code).maybeSingle();
      if (error || !session) throw new Error("Session not found. Check the code with your teacher.");
      if (!studentName.trim()) throw new Error("Enter your name first.");
      const board = { session_code: code, student_name: studentName.trim(), student_key: studentKey, fen: session.start_fen, pgn: "", move_list: [] };
      const { data, error: insertError } = await supabase.from("student_boards").upsert(board, { onConflict: "session_code,student_key" }).select().single();
      if (insertError) throw insertError;
      setMyBoard(data); setRoomCode(code); setTitle(session.title);
      history.replaceState({}, "", `?room=${code}`);
      setMessage("You have joined the exercise.");
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }

  async function studentMove(from, to) {
    if (!myBoard) return false;
    const chess = new Chess(myBoard.fen);
    let move;
    try { move = chess.move({ from, to, promotion: "q" }); } catch { return false; }
    if (!move) return false;
    const next = { ...myBoard, fen: chess.fen(), pgn: chess.pgn(), move_list: [...(myBoard.move_list || []), move.san], updated_at: new Date().toISOString() };
    setMyBoard(next);
    const { error } = await supabase.from("student_boards").update({ fen: next.fen, pgn: next.pgn, move_list: next.move_list, updated_at: next.updated_at }).eq("id", myBoard.id);
    if (error) setMessage("Move made locally, but could not sync: " + error.message);
    return true;
  }

  async function resetMyBoard() {
    const { data: session } = await supabase.from("chess_sessions").select("start_fen").eq("code", roomCode).single();
    if (!session || !myBoard) return;
    const next = { ...myBoard, fen: session.start_fen, pgn: "", move_list: [], updated_at: new Date().toISOString() };
    setMyBoard(next);
    await supabase.from("student_boards").update({ fen: next.fen, pgn: "", move_list: [], updated_at: next.updated_at }).eq("id", myBoard.id);
  }

  const studentUrl = `${location.origin}${location.pathname}?room=${roomCode}`;
  const selected = boards.find(b => b.id === (myBoard?.id)) || boards[0];

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brand-icon">♞</span><div><strong>ChessClass</strong><small>TEACHING ROOM</small></div></div>
      <div className="top-actions"><span className={`connection ${hasSupabase ? "online" : ""}`}>{hasSupabase ? "SERVER CONNECTED" : "SETUP REQUIRED"}</span><button className="ghost" onClick={() => { setPage("teacher"); setMessage(""); }}>Teacher</button><button className="ghost" onClick={() => { setPage("student"); setMessage(""); }}>Student</button></div>
    </header>

    {page === "teacher" ? <section className="content">
      <div className="intro"><div className="eyebrow">TEACHER WORKSPACE</div><h1>Prepare a position.<br/><em>Watch them think.</em></h1><p>Import a chess position, open a classroom session, and follow every student's moves from your dashboard.</p></div>
      <div className="layout">
        <section className="panel setup-panel">
          <div className="section-heading"><div><span className="step">01</span><h2>Set up an exercise</h2></div><span className="muted">POSITION SOURCE</span></div>
          <label>Exercise title</label><input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Find the best move"/>
          <label>Paste a Lichess URL, FEN or PGN</label>
          <textarea rows="5" value={positionInput} onChange={e => setPositionInput(e.target.value)} placeholder={"Lichess game/study link, FEN, or PGN...\n\nExample FEN:\nrnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"} />
          <div className="button-row"><button className="secondary" onClick={importPosition} disabled={busy}>Import position</button><button className="text-button" onClick={() => { setStartFen(START_FEN); setStartPgn(""); setMessage("Starting position selected."); }}>Use starting position</button></div>
          <div className="preview-label">POSITION PREVIEW</div>
          <Board fen={startFen} disabled />
          <button className="primary full" onClick={createSession} disabled={busy}>{busy ? "Please wait..." : "Create classroom session"} <span>↗</span></button>
          {message && <p className="message">{message}</p>}
        </section>

        <section className="panel monitor-panel">
          <div className="section-heading"><div><span className="step">02</span><h2>Live classroom</h2></div><span className="live-dot">● LIVE</span></div>
          {roomCode ? <>
            <div className="room-card"><div><span className="muted">ROOM CODE</span><strong className="room-code">{roomCode}</strong></div><button className="secondary" onClick={() => navigator.clipboard.writeText(studentUrl)}>Copy student link</button></div>
            <p className="share-url">{studentUrl}</p>
            <div className="student-list-head"><h3>Students</h3><span>{boards.length} joined</span></div>
            {boards.length ? <div className="student-list">{boards.map(b => <button key={b.id} className={`student-row ${selected?.id === b.id ? "active" : ""}`} onClick={() => setMyBoard(b)}><span className="avatar">{b.student_name.slice(0,1).toUpperCase()}</span><span className="student-info"><strong>{b.student_name}</strong><small>{(b.move_list || []).length} moves · updated {new Date(b.updated_at).toLocaleTimeString()}</small></span><span>›</span></button>)}</div> : <div className="empty-state"><span>♙</span><strong>Waiting for students</strong><p>Share the student link or room code to let them join.</p></div>}
            {selected && <div className="selected-board"><div className="student-list-head"><h3>{selected.student_name}'s board</h3><span>LIVE VIEW</span></div><Board fen={selected.fen} disabled /><div className="move-history"><span className="muted">MOVE HISTORY</span><p>{(selected.move_list || []).join("  ·  ") || "No moves yet"}</p></div></div>}
          </> : <div className="empty-state tall"><span>♜</span><strong>No active session</strong><p>Create an exercise to generate a room link for your students.</p></div>}
        </section>
      </div>
      <p className="footnote">ChessClass is an independent teaching tool and is not affiliated with Lichess.</p>
    </section> : <section className="student-content">
      <div className="student-welcome"><div className="eyebrow">STUDENT WORKSPACE</div><h1>Your board.<br/><em>Your next move.</em></h1><p>Join your teacher's room and solve the position at your own pace.</p></div>
      {!myBoard ? <section className="panel join-panel"><h2>Join a classroom</h2><label>Room code</label><input value={roomCode} onChange={e => setRoomCode(e.target.value.toUpperCase())} placeholder="Enter code"/>
        <label>Your name</label><input value={studentName} onChange={e => setStudentName(e.target.value)} placeholder="Enter your name"/>
        <button className="primary full" onClick={joinRoom} disabled={busy}>{busy ? "Joining..." : "Join exercise"} <span>→</span></button>{message && <p className="message">{message}</p>}
      </section> : <section className="panel student-play"><div className="section-heading"><div><span className="step">LIVE</span><h2>{title}</h2></div><span className="live-dot">CONNECTED</span></div><p className="muted">Make your moves on the board. Your teacher can see them live.</p><Board fen={myBoard.fen} onMove={studentMove}/><div className="move-history"><span className="muted">YOUR MOVES</span><p>{(myBoard.move_list || []).join("  ·  ") || "Make your first move"}</p></div><div className="button-row"><button className="secondary" onClick={resetMyBoard}>Reset position</button><button className="text-button" onClick={() => { setMyBoard(null); setMessage(""); }}>Leave board</button></div>{message && <p className="message">{message}</p>}</section>}
    </section>}
  </main>;
}
