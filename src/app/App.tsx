import './App.css';
import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SampleProviderComponent } from './sampleProvider/SampleProviderComponent';
import { useDimension } from './utils/useDimension';
import visualizations from './visualizations';
import { Menubar } from './ui/menubar/Menubar';
import { SettingsComponent } from './settings/SettingsComponent';
import { useAppState, VisualizationAction } from './AppContext';
import { Carousel } from './ui/carousel';
import { VisualizationComponent } from './visualizations/VisualizationComponent';
import { CollapsibleMenubarItem } from './ui/menubar/CollapsibleMenubarItem';
import { PiInfo, PiListMagnifyingGlass, PiSlidersHorizontalDuotone, PiVinylRecord } from 'react-icons/pi';
import { VisualizationInfo } from './visualizations/VisualizationInfo';
import { VisualizationList } from './visualizations/VisualizationList';
import { SampleProvider } from './sampleProvider/SampleProvider';
import { AboutComponent } from './AboutComponent';

export function App() {
  const elementRef = useRef<HTMLDivElement>(null);
  const { width, height } = useDimension(elementRef) ?? { width: 0, height: 0 };
  const { appState, dispatch } = useAppState();
  const location = useLocation();
  const navigate = useNavigate();

  const [sampleProvider, setSampleProvider] = useState<SampleProvider>(new SampleProvider(1, 60, new Float32Array(1)));

  useEffect(() => {
    const pathId = location.pathname.replace('/', '');
    const visualization = visualizations.find(v => v.id === pathId);
    if (visualization) {
      dispatch({ type: VisualizationAction.SET_VISUALIZATION, visualization });
      localStorage.setItem('visualizationId', visualization.id);
    } else {
      const visualizationId = localStorage.getItem('visualizationId');
      const defaultVisualization = visualizationId
        ? visualizations.find(v => v.id === visualizationId) || visualizations[0]
        : visualizations[0];
      navigate(`/${defaultVisualization.id}`, { replace: false });
      dispatch({ type: VisualizationAction.SET_VISUALIZATION, visualization: defaultVisualization });
    }
  }, [location.pathname, navigate, dispatch]);

  const selectVisualization = (id: string) => {
    const visualization = visualizations.find(v => v.id === id);
    if (!visualization) {
      console.error(`Visualization with id ${id} not found`);
      return;
    }
    startTransition(() => {
      navigate(`/${id}`);
      dispatch({ type: VisualizationAction.SET_VISUALIZATION, visualization });
      localStorage.setItem('visualizationId', id);
    });
  };

  const items = useMemo(
    () =>
      visualizations.map(v => {
        const active = appState.visualization?.id === v.id;
        return {
          id: v.id,
          component: (
            <VisualizationComponent
              key={v.id}
              visualization={active ? appState.visualization : v}
              sampleProvider={sampleProvider}
              canvas={{ width, height }}
              isActive={active}
            />
          ),
        };
      }),
    [appState.visualization, sampleProvider, width, height]
  );

  const sampleProviderConfig = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(appState.visualization?.settings?.samples || {}).map(([key, setting]) => [key, setting.value])
      ),
    [appState.visualization?.settings?.samples]
  );

  return (
    <div className="tmusic" ref={elementRef} style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
      <Carousel items={items} selectedId={appState.visualization?.id} onSelect={selectVisualization} defaultFocus />
      <Menubar hideTimeout={3000} position="top">
        <CollapsibleMenubarItem icon={PiListMagnifyingGlass}>
          <VisualizationList
            visualizations={visualizations}
            selectedId={appState.visualization?.id}
            onSelect={selectVisualization}
          />
        </CollapsibleMenubarItem>
      </Menubar>
      <Menubar hideTimeout={3000}>
        <CollapsibleMenubarItem icon={PiInfo}>
          <AboutComponent />
        </CollapsibleMenubarItem>
        <CollapsibleMenubarItem icon={PiVinylRecord}>
          <VisualizationInfo visualization={appState.visualization} />
        </CollapsibleMenubarItem>
        <CollapsibleMenubarItem icon={PiSlidersHorizontalDuotone} key={`settings-${appState.visualization?.id}`}>
          <SettingsComponent />
        </CollapsibleMenubarItem>
        {appState.visualization?.menuItems?.map((item, index) => {
          const ItemComponent = item.component;
          return (
            <CollapsibleMenubarItem key={`menu-item-${appState.visualization?.id}-${index}`} icon={item.icon}>
              <ItemComponent />
            </CollapsibleMenubarItem>
          );
        })}
        <SampleProviderComponent onSampleProviderChange={setSampleProvider} config={sampleProviderConfig} />
      </Menubar>
    </div>
  );
}
