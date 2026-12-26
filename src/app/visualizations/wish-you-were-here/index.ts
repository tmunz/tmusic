import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { WishYouWereHere } from './visualization/WishYouWereHere';

const wishYouWereHere: Visualization = {
  id: 'wish-you-were-here',
  title: 'Wish You Were Here',
  artist: 'Pink Floyd',
  year: 1975,
  genre: 'Progressive Rock',
  nationality: 'British',
  design: 'Hipgnosis',
  imgSrc: require('./wish-you-were-here.jpg'),
  description:
    "'Wish You Were Here' is the ninth studio album by English rock band Pink Floyd, released on 12 September 1975. Built around 'Shine On You Crazy Diamond', a tribute to founding member Syd Barrett, it deals with absence and with the music industry's coldness. The cover photographed by Aubrey Powell on the Warner Bros. backlot in Burbank, shows two businessmen shaking hands, one of them on fire: an image of people who withhold their true feelings for fear of getting burned. The stuntman Ronnie Rondell wore a fire-retardant suit under the business suit and a wig over a hood, and the shot took fifteen attempts; on one of them a gust of wind blew the flames into his face and burnt off his moustache.",
  component: WishYouWereHere,
  color: '#ffffff',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 96 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How high the music lets the flames burn, and how far its wind blows them to the right',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:0bCAjiUamIFqKJsekOYuRw',
};

export default wishYouWereHere;
