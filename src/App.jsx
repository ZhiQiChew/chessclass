import React, { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { hasSupabase, supabase } from "./supabase";

const START_FEN = new Chess().fen();
const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const makeKey = () => {
  const k = "chessclass_student_key";
  let value = localStorage.getItem(k);
  if (!value) {
    value = crypto.randomUUID();
    localStorage.setItem(k, value);
  }
  return value;
};

function parsePosition(text) {
  const raw = text.trim();
  if (!raw) throw new Error("Paste a FEN, PGN, or Lichess URL first.");
  if (/lichess\.org\//i.test(raw)) return { kind: "url", value: raw };

  // Try PGN first. loadPgn throws when the text is not valid PGN.
  const pgnGame = new Chess();
  try {
    pgnGame.loadPgn(raw);
    if (pgnGame.history().length > 0 || raw.includes("[")) {
      return { kind: "position", fen: pgnGame.fen(), pgn: pgnGame.pgn() };
    }
  } catch {
    // Continue and try FEN.
  }

  try {
    const fenGame = new Chess();
    fenGame.load(raw);
    return { kind: "position", fen: fenGame.fen(), pgn: "" };
  } catch {
    throw new Error("That position could not be read. Check the FEN or PGN format.");
  }
}

async function importLichess(url) {
  const clean = url.trim();
  const study = clean.match(/lichess\.org\/study\/([A-Za-z0-9]{8,12})/i);
  const game = clean.match(/lichess\.org\/([A-Za-z0-9]{8,12})(?:\/([A-Za-z0-9]+))?/i);
  let endpoint = "";
  if (study) endpoint = `https://lichess.org/api/study/${study[1]}.pgn`;
  else if (game) endpoint = `https://lichess.org/game/export/${game[1]}?clocks=false&evals=false`;
  else throw new Error("This Lichess link is not recognised. Try a public game or study link.");

  const response = await fetch(endpoint, {
    headers: { Accept: "application/x-chess-pgn" },
  });
  if (!response.ok) {
    throw new Error("Lichess could not provide this game or study. Check that it is public, or paste its FEN/PGN directly.");
  }
  const pgn = await response.text();
  const chess = new Chess();
  chess.loadPgn(pgn);
  return { fen: chess.fen(), pgn };
}

function Board({ fen, onMove, orientation = "white", disabled = false, showHints = true }) {
  const [selectedSquare, setSelectedSquare] = useState(null);
  const chess = useMemo(() => {
    const game = new Chess();
    try {
      game.load(fen || START_FEN);
    } catch {
      game.load(START_FEN);
    }
    return game;
  }, [fen]);

  useEffect(() => {
    setSelectedSquare(null);
  }, [fen]);

  const legalMoves = selectedSquare
    ? chess.moves({ square: selectedSquare, verbose: true })
    : [];

  const squareStyles = {};
  if (showHints && selectedSquare) {
    squareStyles[selectedSquare] = {
      background: "rgba(255, 215, 0, 0.42)",
    };
    legalMoves.forEach((move) => {
      squareStyles[move.to] = {
        background: move.captured
          ? "radial-gradient(transparent 52%, rgba(30, 30, 30, 0.32) 54%)"
          : "radial-gradient(rgba(30, 30, 30, 0.32) 19%, transparent 21%)",
      };
    });
  }
