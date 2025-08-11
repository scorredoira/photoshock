# Claude Code - Photoshock Project

## Development Setup

### Local Development Server
- **Port**: 9090
- **URL**: http://localhost:9090
- **Command**: Sistema ya está escuchando en 9090. Si no está activo, se puede lanzar manualmente.

**Important**: 
- Para desarrollo, NO usar `npm run dev` (que lanza Electron)
- NO lanzar servidor Python (`python -m http.server`) - el sistema ya maneja esto
- En su lugar, usar el servidor local que escucha en puerto 9090

## Project Overview

Photoshock es un mini clon de Adobe Photoshop 3.0 desarrollado con tecnologías web (HTML5 Canvas, CSS3, JavaScript vanilla) y convertido a aplicación nativa usando Electron.

### Características Implementadas
- Sistema completo de capas
- Herramientas básicas (Move, Selection, Brush, Eraser, Text, Crop, etc.)
- Sistema de transformaciones (Scale, Rotate, Skew, Distort)
- Menú Select con Border Radius para selecciones redondeadas
- Copy/paste que respeta border radius
- Export con detección de formato original
- Interfaz estilo Photoshop 3.0 / Windows 95

### Archivos Principales
- `app.js` - Lógica principal de la aplicación
- `tools.js` - Herramientas avanzadas y sistema de selecciones
- `layers.js` - Gestión del sistema de capas
- `borderRadius.js` - Funcionalidad de border radius para selecciones
- `resizeExport.js` - Redimensionamiento y exportación
- `filters.js` - Filtros de imagen
- `transform.js` - Sistema de transformaciones

### Comandos de Build
```bash
# Desarrollo (servidor local)
npm run serve  # Puerto 9090

# Aplicación Electron
npm run dev    # Solo para testing nativo
npm start      # Modo producción

# Build para distribución
npm run build      # Todas las plataformas
npm run build-win  # Solo Windows
npm run build-mac  # Solo macOS
npm run build-linux # Solo Linux
```

### Funcionalidades Recientes
- **Border Radius para selecciones**: Menú Select → Border Radius...
  - Modal draggable con preview en tiempo real
  - Soporte para esquinas uniformes o individuales
  - Copy/paste respeta las esquinas redondeadas usando canvas clipping

### Notas de Desarrollo
- El proyecto está configurado tanto para web como para Electron
- El formato original del archivo se detecta automáticamente al exportar
- Las selecciones soportan border radius que se aplica visualmente y funcionalmente

## ⚠️ IMPORTANTE: Sistema de Coordenadas

**El proyecto tiene DOS sistemas de coordenadas diferentes:**

### 1. Coordenadas de Canvas (layer.canvas)
- **Usadas por**: `renderCanvas()`, operaciones de layer, `drawImage()`
- **Características**: Coordenadas directas sin transformaciones
- **Ejemplo**: `layerCtx.drawImage(content, x, y)` donde x,y son píxeles reales

### 2. Coordenadas Visuales (DOM)  
- **Usadas por**: Elementos de selección visual, zoom, pan
- **Características**: Coordenadas transformadas por zoom y offset
- **Ejemplo**: `selectionElement.style.left = (x * zoom + offset) + 'px'`

### 🚨 Errores Comunes de Coordenadas

**NUNCA mezclar los dos sistemas:**
- `this.selectionBounds` = coordenadas de canvas
- `selectionElement.style` = coordenadas visuales  
- `renderCanvas()` NO aplica zoom - trabaja en coordenadas puras de canvas

**Para operaciones de layer:**
```js
// ✅ CORRECTO: Usar coordenadas de canvas directamente
layerCtx.drawImage(content, selectionBounds.x, selectionBounds.y);

// ❌ INCORRECTO: Aplicar zoom a operaciones de layer  
layerCtx.drawImage(content, selectionBounds.x * zoom, selectionBounds.y * zoom);
```

**Para elementos visuales:**
```js
// ✅ CORRECTO: Aplicar zoom y offset
element.style.left = (bounds.x * zoom + offset) + 'px';

// ❌ INCORRECTO: Usar coordenadas de canvas directamente
element.style.left = bounds.x + 'px';
```

### 🛠️ Patrón de Movimiento sin Halos

Para mover contenido sin dejar halos:
1. **Backup**: Guardar estado limpio del layer
2. **Clear + Restore**: Limpiar layer completo y restaurar backup  
3. **Draw**: Dibujar contenido en nueva posición
4. **Render**: Una sola llamada a `renderCanvas()`

```js
// ✅ CORRECTO: Sin halos
layerCtx.clearRect(0, 0, width, height);
layerCtx.drawImage(layerBackup, 0, 0);  
layerCtx.drawImage(content, newX, newY);
this.app.renderCanvas(); // Una sola vez

// ❌ INCORRECTO: Deja halos
layerCtx.globalCompositeOperation = 'destination-out';
layerCtx.fillRect(oldX, oldY, w, h); // Cada frame deja rastros
```

## 🐛 LECCIONES APRENDIDAS: Problemas de Coordenadas en Selection System

**Resumen del bug complejo que costó mucho resolver:**

### El Problema Principal
Las selecciones se movían correctamente durante el drag, pero al presionar **Enter** para aplicar:
- Aparecía contenido duplicado en posición incorrecta (0,0 + offset) 
- Si no se movía la selección, toda la imagen se volvía blanca excepto la selección

### Root Causes Identificados

#### 1. **Sistemas de Coordenadas Inconsistentes** 
- `updateMovingContent()` usaba `coordinateSystem.positionContentOnLayer()` ✅
- `commitSelection()` usaba conversiones manuales diferentes ❌  
- **Resultado**: Mismas coordenadas lógicas → posiciones físicas diferentes

#### 2. **Backup del Layer Corrompido**
```js
// ❌ INCORRECTO: Corrompe el backup 
backupCtx.globalCompositeOperation = 'destination-out';
backupCtx.fillRect(x, y, w, h); // Backup queda con agujero

// ✅ CORRECTO: Backup intacto
// Solo modificar el layer activo, nunca el backup
```

#### 3. **Variables de Estado Inconsistentes**
- `this.contentPosition` se corrompía durante el flujo
- `this.selectionBounds` tenía valores correctos pero se destruía en `clearSelection()`
- **Orden incorrecto**: Usaba variables después de limpiarlas

#### 4. **Timing de Limpieza Incorrecto** 
```js
// ❌ INCORRECTO: 
this.clearSelection(); // Destruye selectionBounds 
positionContent(this.selectionBounds.x); // undefined!

// ✅ CORRECTO:
const x = this.selectionBounds.x; // Capturar ANTES
this.clearSelection(); // Limpiar
positionContent(x); // Usar valor capturado
```

### La Solución Final
**Principio**: Usar EXACTAMENTE el mismo sistema en ambos flujos:

```js
// updateMovingContent() y commitSelection() ahora usan:
this.app.coordinates.positionContentOnLayer(layer, content, canvasX, canvasY);
```

### Por Qué Fue Tan Difícil de Debuggear
1. **Múltiples bugs simultáneos** - Cada fix parcial revelaba el siguiente
2. **Estados inconsistentes** - Variables correctas en un momento, corruptas en otro  
3. **Timing sensible** - El orden de limpieza importaba críticamente
4. **Sistemas duplicados** - Dos pipelines diferentes para la misma funcionalidad
5. **Debug logs engañosos** - Variables cambiaban entre log y uso

### Patrón para Evitar en el Futuro
❌ **No crear múltiples sistemas para la misma funcionalidad**  
✅ **Usar un sistema unificado (como coordinateSystem.js) consistentemente**