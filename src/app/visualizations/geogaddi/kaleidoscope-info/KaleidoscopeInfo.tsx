import './KaleidoscopeInfo.css';

const IMAGES = {
  brewster: require('./assets/brewster.jpg'),
  treatise: require('./assets/treatise.jpg'),
};

export const KaleidoscopeInfo = () => {
  return (
    <div className="kaleidoscope-info">
      <h2>The Kaleidoscope</h2>
      <div className="kaleidoscope-content">
        <p>
          A kaleidoscope is a tube with two or more mirrors tilted towards each other. Whatever lies at its far end is
          reflected again and again, and seen through the tube it becomes one symmetrical pattern. Turn the tube, and
          the loose pieces of coloured glass in its cell fall into a new one.
        </p>
        <p>
          The Scottish physicist David Brewster came across the effect in 1814, while experimenting with polarised light
          between plates of glass. He named his instrument after the Greek words for beautiful, form and to look, and
          patented it in July 1817. But the maker he had engaged showed one to London opticians, and it was copied
          before his own were ready: an estimated two hundred thousand kaleidoscopes sold in London and Paris within
          three months, and Brewster reckoned that at most a thousand of them were made correctly.
        </p>

        <div className="kaleidoscope-images kaleidoscope-images-same-height">
          <div className="kaleidoscope-image-item" style={{ flexGrow: 400 / 501 }}>
            <img src={IMAGES.brewster} alt="David Brewster, painted by John Watson-Gordon (1864)" />
            <p className="image-caption">David Brewster (1864)</p>
          </div>
          <div className="kaleidoscope-image-item" style={{ flexGrow: 640 / 620 }}>
            <img
              src={IMAGES.treatise}
              alt="Patterns of three and four mirrors in Brewster’s ‘Treatise on the Kaleidoscope’ (1819)"
            />
            <p className="image-caption">Three and four mirrors (1819)</p>
          </div>
        </div>

        <p>
          With two mirrors the pattern is a star around the middle, and the narrower the angle between them, the more
          points it has. In his ‘Treatise on the Kaleidoscope’ (1819) Brewster added a third mirror: at angles of 60°
          the three repeat each other without end and fill the whole view with triangles, which he found ‘uncommonly
          splendid’. He even imagined the kaleidoscope as an instrument for the eye like music for the ear: a simple
          machine would move its pieces past the mirrors, at a speed suited to the effect intended.
        </p>
        <p>
          The cover of ‘Geogaddi’ is such a view: three mirrors turn trees in front of a glowing sky into a star. Here
          the music turns the tube, every beat gives it a push, and the sky behind the trees glows with what is heard,
          the newest in the middle.
        </p>
      </div>
    </div>
  );
};
