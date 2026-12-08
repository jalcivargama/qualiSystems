# Pendiente técnico: evasión de obstáculos en aristas

**Estado:** aprobado como mejora futura de baja prioridad. **No implementar** hasta nueva autorización.

## Causa raíz

El routing ortogonal (nativo y el de paralelas) solo considera los extremos de la arista. Si hay un componente en el corredor entre origen y destino (p. ej. DBLINK hacia *DB SAC MX PRO* atravesando *Sistema SAC*), el path lo cruza. Afecta a relaciones **simples y paralelas**.

## Limitación nativa (ng-diagram 1.4.0)

La librería **no** ofrece obstacle avoidance. Los routings built-in miran únicamente los dos extremos (`EdgeRoutingConfig` solo expone `firstLastSegmentLength` / `maxCornerRadius`). Para rodear nodos, la documentación remite a puntos de un motor de layout externo (ELK), que no se adaptan al drag sin re-layout.

## Alternativa recomendada (B)

Extensión mínima del enrutamiento actual:

1. Detectar intersección path ↔ AABB de nodos ajenos.
2. Probar lados de anclaje floating alternativos.
3. Si hace falta, desvío ortogonal local alrededor del obstáculo.
4. Conservar separación de paralelas, floating dinámico, labels/flechas/selección.
5. No tratar el bbox de grupos expandidos como obstáculo al enlazar hijos.

Descartado por ahora: solución 100 % nativa (inexistente) y motor A* completo (alto costo). ELK no cubre el recálculo dinámico sin mover posiciones manuales.

## Fuera de alcance hasta nueva aprobación

- No z-index como “solución”.
- No nuevas librerías.
- No cambios de BACK / contratos / Explorador.
