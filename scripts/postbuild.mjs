// GitHub Pages : 404.html = copie de index.html pour que les liens directs
// (ex. /pokemon-tracker/scelles) chargent l'app au lieu d'une page d'erreur.
import { copyFileSync, writeFileSync } from 'node:fs'

copyFileSync('dist/index.html', 'dist/404.html')
writeFileSync('dist/.nojekyll', '')
console.log('postbuild : 404.html et .nojekyll créés')
