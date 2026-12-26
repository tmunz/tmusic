import { ComponentType } from 'react';
import { AnalysisPage } from './AnalysisPage';

/** A static page, that is no visualization. */
export interface Page {
  id: string;
  component: ComponentType;
}

/** What all static pages are below: no visualization has this id. */
export const PAGES_PATH = '/_';

const pages: Page[] = [{ id: 'analysis', component: AnalysisPage }];

export default pages;
