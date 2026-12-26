import './DrosteInfo.css';

const cocoaTin = require('./assets/droste-cocoa-tin.jpg');
const stefaneschiTriptych = require('./assets/stefaneschi-triptych.jpg');
const printGallery = require('./assets/print-gallery.jpg');
const photograph = require('./assets/photograph.jpg');
const oneCopy = require('./assets/one-copy.jpg');
const manyCopies = require('./assets/many-copies.jpg');
const cover = require('../innerspeaker.jpg');

export const DrosteInfo = () => {
  return (
    <div className="droste-info">
      <h2>The Droste Effect</h2>
      <div className="droste-content">
        <p>
          A picture shows the Droste effect when it contains a smaller version of itself, which contains a smaller one
          again, and so on. In theory this never ends; in practice it stops where the next copy would be too small to
          see.
        </p>
        <p>
          It is named after a Dutch brand of cocoa. From 1904 on, the tins of Droste showed a nurse with a tray, and on
          the tray, next to a cup of cocoa, stood a tin with the same nurse. The picture is attributed to Jan Misset;
          the poet and columnist Nico Scheepmaker made the name popular in the late 1970s.
        </p>
        <p>
          The idea is much older, and art history calls it 'mise en abyme'. In Giotto's Stefaneschi Triptych, painted in
          the early 14th century, Cardinal Stefaneschi kneels before Saint Peter and offers him the very altarpiece he
          is painted on.
        </p>

        <div className="droste-images droste-images-same-height">
          <div className="droste-image-item" style={{ flexGrow: 500 / 972 }}>
            <img src={cocoaTin} alt="A tin of Droste cocoa" />
            <p className="image-caption">A tin of Droste cocoa</p>
          </div>
          <div className="droste-image-item" style={{ flexGrow: 500 / 589 }}>
            <img src={stefaneschiTriptych} alt="Giotto: Stefaneschi Triptych (detail)" />
            <p className="image-caption">Giotto: Stefaneschi Triptych (detail)</p>
          </div>
        </div>

        <p>
          M. C. Escher bent it into a spiral. In his lithograph 'Print Gallery' (1956) a man looks at a print of a town
          in which the gallery he is standing in appears. Escher left the centre blank; in 2003 the mathematicians Bart
          de Smit and Hendrik Lenstra worked out what belongs there: the whole picture again, about 22.6 times smaller
          and turned by about 158 degrees.
        </p>

        <div className="droste-images">
          <div className="droste-image-item">
            <img src={printGallery} alt="M. C. Escher: Print Gallery (1956)" />
            <p className="image-caption">M. C. Escher: Print Gallery (1956), © The M.C. Escher Company</p>
          </div>
        </div>

        <p>
          The cover of 'Innerspeaker' needs no turning. The mirrored photograph is laid on itself, a little smaller and
          cut to a circle, and then again and again, always towards the same point at the foot of the valley. Where the
          circle catches the tip of a branch, a row of leaves runs down into the valley, and the mountainside turns into
          steps. Here each copy measures 82 percent of the one around it, so the tenth is down to 14 percent.
        </p>

        <div className="droste-images">
          <div className="droste-image-item">
            <img src={photograph} alt="The photograph, mirrored" />
            <p className="image-caption">The photograph, mirrored</p>
          </div>
          <div className="droste-image-item">
            <img src={oneCopy} alt="One copy in a circle" />
            <p className="image-caption">One copy in a circle</p>
          </div>
          <div className="droste-image-item">
            <img src={manyCopies} alt="Copy upon copy" />
            <p className="image-caption">Copy upon copy</p>
          </div>
          <div className="droste-image-item">
            <img src={cover} alt="Leif Podhajsky's cover (2010)" />
            <p className="image-caption">Leif Podhajsky's cover (2010)</p>
          </div>
        </div>
      </div>
    </div>
  );
};
