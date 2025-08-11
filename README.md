# Photoshock - A Photoshop 3.0 Mini Clone

## Descripción del Proyecto

Este es un mini clon de Adobe Photoshop 3.0 desarrollado en HTML, CSS y JavaScript vanilla. El objetivo es reproducir fielmente el look and feel, las herramientas básicas y los shortcuts del Photoshop 3.0 original de 1994.

## Características Implementadas

### 🎨 Interfaz de Usuario
- **Barra de menús** estilo Windows 95 con menús File, Edit, Image, Layer, Select
- **Barra de herramientas** de dos columnas con botones 3D que se ven presionados al seleccionarlos
- **Panel de capas** con miniaturas que muestran el contenido real de cada capa
- **Panel de propiedades** que cambia según la herramienta seleccionada
- **Selector de colores** con cajas de primer plano/fondo intercambiables
- **Barra de estado** que muestra el estado actual

### 🛠️ Herramientas Básicas
- **Move Tool (V)** - Mover capas y contenido seleccionado
  - Con selección activa: Arrastra dentro del área para mover contenido seleccionado
  - Sin selección: Mueve toda la capa actual
  - Flechas: Mueve pixel a pixel (capa o contenido seleccionado)
- **Selection Tool (M)** - Selección rectangular con "marching ants"
  - Clic+arrastra: Crea nueva selección rectangular
  - Sin Ctrl/Cmd: Mueve solo el rectángulo de selección
  - Con Ctrl/Cmd: Mueve el rectángulo y el contenido seleccionado
  - Handles de redimensionamiento: Arrastra para cambiar tamaño de selección
  - Ctrl/Cmd + Handle: Redimensiona y escala el contenido seleccionado
  - Enter: Aplica los cambios / Escape: Cancela la selección
- **Brush Tool (B)** - Pincel con tamaño, opacidad y dureza ajustables
- **Eraser Tool (E)** - Borrador con configuraciones similares al pincel
- **Text Tool (T)** - Insertar texto con fuente, tamaño y estilo personalizable
- **Crop Tool (C)** - Recortar canvas con previsualización visual
- **Zoom Tool (Z)** - Zoom in/out con Alt+click
- **Hand Tool (H)** - Navegación por el canvas

### 🔧 Funcionalidades del Sistema de Capas
- **Gestión de capas** - Crear, duplicar, eliminar capas
- **Visibilidad** - Toggle de visibilidad por capa
- **Opacidad y modos de mezcla** - Control completo por capa
- **Reordenamiento** - Drag and drop para cambiar orden
- **Miniaturas en tiempo real** - Las thumbnails se actualizan automáticamente mostrando el contenido real

### 🎛️ Sistema de Transformaciones (Photoshop 3.0 Style)
- **Layer > Transform > Scale** - Redimensionar solo con handles de esquina
- **Layer > Transform > Rotate** - Rotación con handle central 
- **Layer > Transform > Skew** - Sesgar con todos los handles
- **Layer > Transform > Distort** - Distorsión libre
- **Flip Horizontal/Vertical** - Voltear capas
- **Rotate 90° CW/CCW** - Rotaciones en ángulos fijos
- **Enter** para aplicar, **Escape** para cancelar (workflow PS 3.0)

### ⌨️ Keyboard Shortcuts (Photoshop 3.0 Compatible)
- **V** - Move Tool
- **M** - Selection Tool  
- **B** - Brush Tool
- **E** - Eraser Tool
- **T** - Text Tool
- **C** - Crop Tool
- **Z** - Zoom Tool
- **H** - Hand Tool
- **X** - Intercambiar colores primer plano/fondo
- **D** - Resetear colores (negro/blanco)
- **Ctrl+Z** - Deshacer
- **Ctrl+Shift+Z** - Rehacer
- **Ctrl+C** - Copiar selección al clipboard
- **Ctrl+V** - Pegar como nueva capa
- **Ctrl+N** - Nuevo documento
- **Ctrl+O** - Abrir imagen
- **Ctrl+S** - Guardar
- **Delete** - Eliminar capa actual
- **Enter** - Aplicar transformación/selección
- **Escape** - Cancelar transformación/selección
- **Flechas** - Con selección activa: mueve rectángulo
- **Ctrl/Cmd+Flechas** - Con selección activa: mueve contenido

### 🎯 Características Avanzadas
- **Sistema de historial** - Deshacer/rehacer ilimitado
- **Transformaciones** - Escalar, rotar, mover con handles visuales
- **Arrastrar y soltar** - Soporte para imágenes externas
- **Autoguardado** - Preserva el trabajo automáticamente
- **Exportación** - Guardar como PNG, JPEG, etc.

## Tecnologías Utilizadas
- **HTML5 Canvas** para renderizado de gráficos
- **CSS3** para el estilo vintage Windows 95
- **JavaScript ES6+** para toda la lógica de la aplicación
- **Web APIs** para manejo de archivos y clipboard

## Arquitectura del Código

### Archivos Principales
- `index.html` - Estructura de la interfaz
- `styles.css` - Estilos que recrean la apariencia de Photoshop 3.0
- `app.js` - Lógica principal de la aplicación
- `layers.js` - Gestión del sistema de capas
- `tools.js` - Implementación de herramientas avanzadas

### Clases Principales
- `PhotoshopApp` - Clase principal que coordina toda la aplicación
- `LayerManager` - Manejo de operaciones con capas
- `ToolsManager` - Implementación de herramientas especializadas

## Instalación y Uso

1. Clonar o descargar el proyecto
2. Abrir `index.html` en un navegador moderno
3. ¡Comenzar a crear arte digital como en 1994!

## Compatibilidad

- **Navegadores**: Chrome, Firefox, Safari, Edge (versiones modernas)
- **Dispositivos**: Funciona mejor en desktop con mouse
- **Resolución**: Optimizado para pantallas de 1024x768 o superior

## Roadmap de Características Futuras

### Herramientas Pendientes
- [ ] Eyedropper Tool (I)
- [ ] Paint Bucket Tool (G)
- [ ] Lasso Tool (L)
- [ ] Magic Wand Tool (W)
- [ ] Rubber Stamp Tool (S)

### Funcionalidades Avanzadas
- [ ] Filtros básicos (Blur, Sharpen, etc.)
- [ ] Ajustes de imagen (Brightness/Contrast, Hue/Saturation)
- [ ] Sistema de selecciones más avanzado
- [ ] Soporte para formatos PSD simplificados
- [ ] Paleta de colores indexados
- [ ] Patrones y texturas

### Mejoras de UX
- [ ] Tooltips más detallados
- [ ] Menús contextuales completos
- [ ] Diálogos modales para configuraciones
- [ ] Indicadores de progreso para operaciones largas

## Notas de Desarrollo

### Comandos Útiles
- No hay sistema de build - es vanilla JavaScript
- Abrir directamente en navegador para desarrollo
- Usar DevTools para debugging

### Estructura de Datos
- Las capas se almacenan como objetos con canvas individuales
- El historial mantiene estados completos del canvas
- Los colores se gestionan en formato hexadecimal

## Contribuciones

Este proyecto busca mantener la fidelidad histórica al Photoshop 3.0. Las contribuciones deben:
1. Respetar la estética y UX de 1994
2. Usar solo tecnologías web estándar
3. Mantener compatibilidad con shortcuts originales
4. Documentar nuevas características en este archivo

## Licencia

Proyecto educativo y de demostración. No afiliado con Adobe Systems.

---

*"Bringing the magic of 1994 digital art to modern web browsers"* ✨