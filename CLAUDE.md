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