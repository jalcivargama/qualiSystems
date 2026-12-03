import { provideNgDiagram } from 'ng-diagram';
import { DiagramLayoutService } from './layout/diagram-layout.service';

/**
 * Providers de una instancia de diagrama.
 * Un solo `provideDiagramEngine()` por host que renderiza `<ng-diagram>`.
 */
export function provideDiagramEngine() {
  return [provideNgDiagram(), DiagramLayoutService];
}
