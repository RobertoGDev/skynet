# Tu modelo 3D

## Piezas OBJ de eldrdpre (CGTrader)

    npm run terminator -- /mnt/e/Descargas/terminator

Crea `terminator.glb` (la figura) y `piezas.glb` (Montaje del T-800). Repítelo si cambias
algún archivo. Las piezas nuevas (brazos, tibias, manos, pies) hay que colocarlas antes en
`scripts/importar-terminator.mjs`. El autor pide que se le cite; revisa la licencia en
CGTrader antes de publicar la web.

## T-600 y T-X

    npm run series -- <carpeta con los STL del T-600> <STL del T-X>

Crea `t600.glb` y `tx.glb`. Sin ellos, esas dos unidades salen bloqueadas en el Montaje.

## Otro modelo

Copia aquí un modelo en formato GLB con el nombre `terminator.glb` y recarga la página.
Sustituye al de serie en el acceso, el mapa de amenazas y Kyle Reese. Se ajusta solo de
tamaño y posición, y reproduce su primera animación si la trae.

Si está en FBX, OBJ o BLEND: ábrelo en Blender y usa Archivo > Exportar > glTF 2.0 (.glb),
sin compresión Draco.

El juego de Montaje usa `piezas.glb` y no cambia con ese archivo.
