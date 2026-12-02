import {
  AfterViewInit,
  Directive,
  ElementRef,
  EventEmitter,
  OnDestroy,
  Output,
  inject,
} from '@angular/core';

@Directive({
  selector: '[appDependencyGraphConnections]',
})
export class DependencyGraphConnectionsDirective implements AfterViewInit, OnDestroy {
  @Output() readonly diagramDrawn = new EventEmitter<void>();
  private readonly graph = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly resizeObserver = new ResizeObserver(() => this.scheduleDraw());
  private readonly mutationObserver = new MutationObserver((records) => {
    const svg = this.graph.querySelector(':scope > .dependency-graph-connections');
    if (records.every((record) => record.target === svg)) return;
    this.observeCards();
    this.scheduleDraw();
  });
  private frame = 0;

  ngAfterViewInit(): void {
    this.resizeObserver.observe(this.graph);
    this.observeCards();
    this.mutationObserver.observe(this.graph, { childList: true, subtree: true });
    this.scheduleDraw();
  }

  ngOnDestroy(): void {
    this.resizeObserver.disconnect();
    this.mutationObserver.disconnect();
    cancelAnimationFrame(this.frame);
  }

  redraw(): void {
    this.scheduleDraw();
  }

  redrawImmediately(): void {
    cancelAnimationFrame(this.frame);
    this.draw();
  }

  private observeCards(): void {
    for (const card of this.graph.querySelectorAll<HTMLElement>('[data-diagram-component-id]')) {
      this.resizeObserver.observe(card);
    }
  }

  private scheduleDraw(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.draw());
  }

  private draw(): void {
    const svg = this.graph.querySelector<SVGSVGElement>(':scope > .dependency-graph-connections');
    if (!svg) return;

    const graphRect = this.graph.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${graphRect.width} ${graphRect.height}`);
    svg.setAttribute('width', String(graphRect.width));
    svg.setAttribute('height', String(graphRect.height));
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'diagram-arrow');
    marker.setAttribute('viewBox', '0 0 8 8');
    marker.setAttribute('refX', '7');
    marker.setAttribute('refY', '4');
    marker.setAttribute('markerWidth', '6');
    marker.setAttribute('markerHeight', '6');
    marker.setAttribute('orient', 'auto-start-reverse');
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    arrow.setAttribute('d', 'M 0 0 L 8 4 L 0 8 z');
    arrow.setAttribute('fill', '#a99ab3');
    marker.append(arrow);
    defs.append(marker);
    const elements: SVGElement[] = [defs];

    for (const edge of this.graph.querySelectorAll<HTMLElement>('.diagram-graph-edge')) {
      const source = this.findCard(edge.dataset['originId']);
      const target = this.findCard(edge.dataset['targetId']);
      if (!source || !target) continue;

      const sourceRect = source.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const sourceX = sourceRect.left - graphRect.left + sourceRect.width / 2;
      const targetX = targetRect.left - graphRect.left + targetRect.width / 2;
      const sourceY = sourceRect.top - graphRect.top + sourceRect.height / 2;
      const targetY = targetRect.top - graphRect.top + targetRect.height / 2;
      const sameRow = Math.abs(sourceY - targetY) < sourceRect.height;
      const startX = sameRow
        ? sourceRect.left - graphRect.left + (sourceX < targetX ? sourceRect.width : 0)
        : sourceX;
      const endX = sameRow
        ? targetRect.left - graphRect.left + (sourceX < targetX ? 0 : targetRect.width)
        : targetX;
      const startY = sameRow
        ? sourceY
        : sourceRect.top - graphRect.top + (sourceY < targetY ? sourceRect.height : 0);
      const endY = sameRow
        ? targetY
        : targetRect.top - graphRect.top + (sourceY < targetY ? 0 : targetRect.height);
      const middleX = (startX + endX) / 2;
      const middleY = (startY + endY) / 2;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute(
        'd',
        sameRow
          ? `M ${startX} ${startY} C ${middleX} ${startY - 16}, ${middleX} ${endY - 16}, ${endX} ${endY}`
          : `M ${startX} ${startY} C ${startX} ${middleY}, ${endX} ${middleY}, ${endX} ${endY}`,
      );
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#c9c0d0');
      path.setAttribute('stroke-width', '1');
      this.setFlowMarkers(path, edge.dataset['flowTipe']);
      elements.push(path);

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', String(middleX));
      label.setAttribute('y', String(middleY - 4));
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('fill', '#427f83');
      label.setAttribute('stroke', '#fff');
      label.setAttribute('stroke-width', '3');
      label.setAttribute('paint-order', 'stroke');
      label.setAttribute('font-size', '8');
      label.textContent = edge.dataset['typeCode'] ?? '';
      elements.push(label);

      const typeName = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      typeName.setAttribute('x', String(middleX));
      typeName.setAttribute('y', String(middleY + 5));
      typeName.setAttribute('text-anchor', 'middle');
      typeName.setAttribute('fill', '#427f83');
      typeName.setAttribute('stroke', '#fff');
      typeName.setAttribute('stroke-width', '3');
      typeName.setAttribute('paint-order', 'stroke');
      typeName.setAttribute('font-size', '7');
      typeName.textContent = edge.dataset['typeName'] ?? '';
      elements.push(typeName);
    }
    svg.replaceChildren(...elements);
    this.diagramDrawn.emit();
  }

  private findCard(id: string | undefined): HTMLElement | null {
    if (!id) return null;
    return Array.from(this.graph.querySelectorAll<HTMLElement>('[data-diagram-component-id]'))
      .find((card) => card.dataset['diagramComponentId'] === id) ?? null;
  }

  private setFlowMarkers(path: SVGPathElement, flow: string | undefined): void {
    const arrowAtStart = flow === 'I' || flow === 'B';
    const arrowAtEnd = flow === 'O' || flow === 'B';
    if (arrowAtStart) path.setAttribute('marker-start', 'url(#diagram-arrow)');
    if (arrowAtEnd) path.setAttribute('marker-end', 'url(#diagram-arrow)');
  }
}
