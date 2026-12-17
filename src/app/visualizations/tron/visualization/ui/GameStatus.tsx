import './GameStatus.css';
import { useShallow } from 'zustand/react/shallow';
import { useTronStore } from '../state/TronStore';

interface GameStatusProps {
  color?: string;
}

export const GameStatus = ({ color = '#66eeff' }: GameStatusProps) => {
  const userId = useTronStore(state => state.userId);
  // Speeds change every frame; subscribe only to what a row displays so the list re-renders
  // when a score, a color or a visible tenth of a second changes.
  const rows = useTronStore(
    useShallow(state =>
      Object.values(state.game.players)
        .sort((a, b) => b.points - a.points)
        .map(
          player =>
            `${player.id}|${player.points}|${player.outsideTimeRemaining.toFixed(1)}|${
              state.characters[player.id]?.color ?? ''
            }`
        )
    )
  );

  return (
    <div className="game-status" style={{ borderColor: color }}>
      <div className="game-status-header" style={{ color }}>
        PLAYERS
      </div>
      <div className="game-status-list">
        {rows.map(row => {
          const [id, points, outsideTime, playerColor] = row.split('|');
          return (
            <div key={id} style={{ borderColor: playerColor || undefined }}>
              <div className="player-name" style={{ color: playerColor || undefined }}>
                {id === userId ? 'USER' : id.toUpperCase()}
              </div>
              <div className="player-points" style={{ color }}>
                {points}
                <span style={{ marginLeft: '8px', opacity: 0.7 }}>({outsideTime}s)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
