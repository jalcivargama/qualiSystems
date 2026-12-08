import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ExploradorDependenciasComponent } from '../explorador-dependencias/explorador-dependencias.component';

@Component({
  selector: 'app-arquitectura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ExploradorDependenciasComponent],
  template: '<app-explorador-dependencias [diagramMode]="true" />',
})
export class ArquitecturaComponent {}
