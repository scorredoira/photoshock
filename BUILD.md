# 🚀 Build Instructions - Photoshock Native App

Este documento contiene las instrucciones completas para convertir Photoshock en una aplicación nativa de escritorio usando Electron.

## 📋 Requisitos Previos

- **Node.js** (versión 16 o superior) - [Descargar aquí](https://nodejs.org/)
- **npm** (incluido con Node.js)
- **Git** (para clonar el proyecto)

## 🛠️ Configuración Inicial

### 1. Instalar Dependencias

```bash
# Instalar todas las dependencias necesarias
npm install
```

Esto instalará:
- `electron` - Framework para aplicaciones de escritorio
- `electron-builder` - Herramienta para generar instaladores

### 2. Verificar Instalación

```bash
# Ejecutar la app en modo desarrollo
npm run dev
```

La aplicación debería abrirse en una ventana nativa de Electron.

## 🎯 Comandos Disponibles

### Desarrollo
```bash
# Ejecutar la app (modo normal)
npm run dev

# Ejecutar en modo producción
npm start

# Ejecutar con DevTools abiertas (para debugging)
npm run dev-tools
```

### Build y Distribución
```bash
# Generar build para todas las plataformas
npm run build

# Generar solo para Windows
npm run build-win

# Generar solo para macOS
npm run build-mac

# Generar solo para Linux
npm run build-linux

# Generar distribución local (sin publicar)
npm run dist
```

## 📦 Estructura de Archivos

```
photoshock/
├── package.json          # Configuración del proyecto y scripts
├── main.js              # Proceso principal de Electron
├── index.html           # Interfaz de la aplicación
├── app.js               # Lógica principal
├── styles.css           # Estilos de la aplicación
├── assets/              # Iconos de la aplicación
│   ├── icon.png         # Icono para Linux
│   ├── icon.ico         # Icono para Windows
│   └── icon.icns        # Icono para macOS
└── dist/                # Archivos generados (creado automáticamente)
```

## 🎨 Iconos de la Aplicación

Para personalizar los iconos de la aplicación, coloca los siguientes archivos en la carpeta `assets/`:

- **Windows**: `icon.ico` (256x256px recomendado)
- **macOS**: `icon.icns` (512x512px recomendado) 
- **Linux**: `icon.png` (512x512px recomendado)

### Generar Iconos Automáticamente

Puedes usar herramientas online como [ICO Convert](https://icoconvert.com/) o instalar `electron-icon-builder`:

```bash
# Instalar generador de iconos
npm install -g electron-icon-builder

# Generar iconos desde un PNG de 1024x1024
electron-icon-builder --input=./icon.png --output=./assets
```

## 📱 Configuración de Build

La configuración de `electron-builder` en `package.json` incluye:

### Windows
- **Formato**: NSIS installer (.exe)
- **Categoría**: Herramientas gráficas
- **Requiere**: Windows 7 o superior

### macOS  
- **Formato**: DMG package (.dmg)
- **Categoría**: Diseño gráfico
- **Requiere**: macOS 10.13 o superior

### Linux
- **Formato**: AppImage (.appimage)
- **Categoría**: Gráficos
- **Requiere**: Ubuntu 18.04+ o equivalente

## 🚀 Distribución

### Método 1: Build Local
```bash
# Generar instaladores para tu plataforma actual
npm run dist
```

Los archivos se generarán en la carpeta `dist/`:
- **Windows**: `Photoshock Setup 1.0.0.exe`
- **macOS**: `Photoshock-1.0.0.dmg`
- **Linux**: `Photoshock-1.0.0.AppImage`

### Método 2: Build Multi-plataforma
```bash
# Desde cualquier sistema, generar para todas las plataformas
npm run build
```

## 🔧 Solución de Problemas

### Error: "electron not found"
```bash
# Reinstalar dependencias
rm -rf node_modules package-lock.json
npm install
```

### Error de permisos en macOS
```bash
# Dar permisos de ejecución
chmod +x dist/Photoshock-1.0.0.dmg
```

### Error de build en Windows
- Asegúrate de tener Visual Studio Build Tools instalado
- O usa Windows Subsystem for Linux (WSL)

### App no abre archivos
- Verifica que `webSecurity: false` esté en `main.js`
- Asegúrate de que los paths sean absolutos

## 📋 Checklist de Pre-distribución

- [ ] Todas las funciones básicas funcionan
- [ ] Los shortcuts de teclado responden
- [ ] Se pueden abrir/guardar archivos
- [ ] Los iconos están en su lugar
- [ ] La aplicación se ve correcta en pantalla completa
- [ ] No hay errores en la consola de DevTools
- [ ] El instalador se genera sin errores

## 🆕 Características Nativas Añadidas

### Menú de Aplicación
- **File**: New, Open, Save, Exit con shortcuts
- **Edit**: Undo, Redo, Copy, Paste
- **View**: DevTools, Zoom, Fullscreen
- **Window**: Minimize, Close

### Shortcuts Nativos
- `Cmd/Ctrl + N`: Nuevo documento
- `Cmd/Ctrl + O`: Abrir archivo
- `Cmd/Ctrl + S`: Guardar
- `Cmd/Ctrl + Z`: Deshacer
- `Cmd/Ctrl + Shift + Z`: Rehacer

### Características de Escritorio
- **Ventana redimensionable** (mínimo 1024x768)
- **Icono en dock/barra de tareas**
- **Arrastrar y soltar archivos**
- **Integración con menú nativo del OS**

## 🌟 Próximos Pasos

1. **Firma de código**: Para distribución sin warnings de seguridad
2. **Auto-updater**: Actualizaciones automáticas
3. **Notificaciones nativas**: Alerts del sistema operativo
4. **Integración con explorador**: Abrir archivos con doble click

---

¡Tu aplicación Photoshock ya está lista para ser una app nativa completa! 🎨✨