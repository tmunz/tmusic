import './CoverItem.css';

interface CoverItemProps {
  imgSrc?: string;
  name: string;
  details: string;
  isActive?: boolean;
  onClick: () => void;
}

/** An entry of a list of covers, for one of them to be chosen. */
export const CoverItem = ({ imgSrc, name, details, isActive = false, onClick }: CoverItemProps) => (
  <li className="cover-item">
    <button
      type="button"
      className={`cover-item-button ${isActive ? 'cover-item-active' : ''}`}
      aria-pressed={isActive}
      onClick={onClick}
    >
      {imgSrc ? <img src={imgSrc} alt="" loading="lazy" /> : <span className="cover-item-no-cover" />}
      <span className="cover-item-name">{name}</span>
      <span className="cover-item-details">{details}</span>
    </button>
  </li>
);
