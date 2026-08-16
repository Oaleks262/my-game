import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Home from './components/Home';
import Lobby from './components/Lobby';
import Game from './components/Game';
import MafiaGame from './components/MafiaGame';
import MetroGame from './components/MetroGame';

export default function App() {
  return <BrowserRouter><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/lobby/:mode" element={<Lobby />} />
    <Route path="/game/:roomCode" element={<Game />} />
    <Route path="/mafia/lobby/:mode" element={<Lobby gameType="mafia" />} />
    <Route path="/mafia/:roomCode" element={<MafiaGame />} />
    <Route path="/metro/lobby/:mode" element={<Lobby gameType="metro" />} />
    <Route path="/metro/:roomCode" element={<MetroGame />} />
    <Route path="*" element={<Home />} />
  </Routes></BrowserRouter>;
}
