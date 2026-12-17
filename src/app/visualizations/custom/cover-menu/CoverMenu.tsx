import './CoverMenu.css';
import { CoverUpload } from '../visualization/CoverUpload';
import { useCustomCover } from '../visualization/CustomCoverStore';

/**
 * The image that is the cover in place of the one of Spotify: to upload, to change, and to do without again.
 */
export const CoverMenu = () => {
  const uploaded = useCustomCover(state => state.uploaded);
  const reset = useCustomCover(state => state.reset);

  return (
    <div className="custom-cover-menu">
      <h2>Cover</h2>
      <div className="custom-cover-menu-actions">
        <CoverUpload className="button">{uploaded ? 'Change cover image' : 'Upload cover image'}</CoverUpload>
        {uploaded && (
          <button type="button" className="button" onClick={reset}>
            Reset
          </button>
        )}
      </div>
      {uploaded && <p className="custom-cover-menu-file">{uploaded.name}</p>}
    </div>
  );
};
