import './ChladniInfo.css';
import { Button } from '../../../ui/button/Button';

const IMAGES = {
  chladni: require('./assets/chladni.jpg'),
  bowing: require('./assets/bowing.png'),
  dieAkustik: require('./assets/die-akustik.jpg'),
  plates: [
    { tone: 500, src: require('./assets/plate-500.jpg') },
    { tone: 1000, src: require('./assets/plate-1000.jpg') },
    { tone: 2000, src: require('./assets/plate-2000.jpg') },
    { tone: 4000, src: require('./assets/plate-4000.jpg') },
  ],
};

export const ChladniInfo = () => {
  return (
    <div className="chladni-info">
      <h2>The Chladni Plate</h2>
      <div className="chladni-content">
        <p>
          When a metal plate rings, it bends in a pattern of standing waves, and along some lines it does not move at
          all. Sand makes the pattern visible: it is thrown off wherever the plate swings and gathers on the lines where
          it stands still. Every tone at which the plate resonates draws its own figure.
        </p>
        <p>
          The figures are named after Ernst Florens Friedrich Chladni (1756-1827), who took a degree in law before he
          turned to sound. He drew a violin bow along the edge of a plate covered with sand and published the figures in
          1787 in ‘Entdeckungen über die Theorie des Klanges’ (Discoveries in the Theory of Sound). Robert Hooke had
          already seen such patterns in 1680, in flour on a glass plate.
        </p>

        <div className="chladni-images chladni-images-same-height">
          <div className="chladni-image-item" style={{ flexGrow: 389 / 440 }}>
            <img src={IMAGES.chladni} alt="Ernst Chladni, around 1825" />
            <p className="image-caption">Ernst Chladni, around 1825</p>
          </div>
          <div className="chladni-image-item" style={{ flexGrow: 440 / 438 }}>
            <img src={IMAGES.bowing} alt="Bowing a Chladni plate (1879)" />
            <p className="image-caption">Bowing a Chladni plate (1879)</p>
          </div>
        </div>

        <p>
          In 1808 Chladni showed his figures at the Paris Academy of Sciences, with Napoleon in the audience, and
          Napoleon set a prize for their mathematical explanation. In the end Sophie Germain was the only one to
          compete. It took her three attempts, and in 1816 she became the first woman to win a prize of the Academy,
          though she did not appear at the ceremony. Her equation for the bending plate was right, but her results did
          not yet match the experiments well.
        </p>
        <p>
          The Swiss physicist Walther Ritz finally worked out the figures of a square plate with free edges in 1909,
          with a method he invented for this very problem and that engineers still use. His figures matched Chladni’s
          drawings. Higher tones draw more and finer lines: for twice as many lines, a plate needs about four times the
          frequency. And where it is held decides which figures it can show: a plate shaken in its centre only shows
          figures that look the same from all four sides.
        </p>

        <div className="chladni-images">
          <div className="chladni-image-item">
            <img src={IMAGES.dieAkustik} alt="Square plates in Chladni’s ‘Die Akustik’ (1802)" />
            <p className="image-caption">Square plates in Chladni’s ‘Die Akustik’ (1802)</p>
          </div>
        </div>

        <p>
          Here the plate is computed with Ritz’s method, and the tone that stands out of the music shakes it from the
          centre (20,000 grains).
        </p>

        <div className="chladni-images">
          {IMAGES.plates.map(({ tone, src }) => (
            <div className="chladni-image-item" key={tone}>
              <img src={src} alt={`The computed plate at ${tone} Hz`} />
              <p className="image-caption">{tone} Hz</p>
            </div>
          ))}
        </div>

        <div className="chladni-action">
          <Button onClick={() => window.open('https://tmunz.github.io/chladni/', '_blank', 'noopener,noreferrer')}>
            Create Your Own Chladni Figures
          </Button>
        </div>
      </div>
    </div>
  );
};
