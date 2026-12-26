import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { CoverSheet, CoverStage } from '../../../ui/cover-stage/CoverStage';
import { IronFilings } from './IronFilings';

export interface DeathMagneticProps {
  sampleProvider: SampleProvider;
  intensity?: number;
  pointer?: number;
}

/** The grave and the coffin of the cover, without the lettering and the filings. */
const GRAVE = require('./grave.jpg');

export const DeathMagnetic = ({ sampleProvider, intensity = 1, pointer = 1 }: DeathMagneticProps) => (
  <CoverStage imageUrl={GRAVE}>
    <IronFilings sampleProvider={sampleProvider} intensity={intensity} pointer={pointer} />
    <CoverSheet imageUrl={GRAVE} maskUrl={require('./grave-mask.png')} renderOrder={1} />
  </CoverStage>
);
