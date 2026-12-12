import {readFile, readdir, writeFile} from 'node:fs/promises'
import {posix} from 'node:path'
import {pathToFileURL} from 'node:url'
import {shop} from './simulation/Equipment.mjs'

const root = new URL('../', import.meta.url)
const read = async file => (await readFile(new URL(file, root), 'utf8')).replaceAll('\r\n', '\n')
const encode = js => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
const three = 'www/assets/threejs/three.min.js'
const entry = 'web/solo/SwitchyardView.mjs'
const dependencies = [three, 'www/assets/js/Utils.js', 'www/assets/js/MapLayoutFormat.js',
    'www/assets/threejs/utils/BufferGeometryUtils.js', 'www/assets/threejs/utils/SkeletonUtils.js',
    'www/assets/js/AlarmEnvironment.js', 'www/assets/js/ZombieAlarmCharacters.js',
    'www/assets/js/WeaponModels.js', 'www/assets/js/Enums.js',
    'www/assets/js/LayoutScene.js', 'www/assets/js/ZombieAlarmView.js', 'www/assets/js/HostageRescueView.js',
    'www/assets/js/ZombieAlarmFatigue.js', 'www/assets/threejs/loaders/GLTFLoader.js',
    'web/solo/AlarmArt.mjs', 'web/solo/AlarmModels.mjs', entry]

export async function portableArt() {
    const directory = new URL('web/solo/art/', root)
    const files = (await readdir(directory)).filter(file => /\.(glb|jpg)$/.test(file)).sort()
    const art = {}
    for (const file of files) art[file] = (await readFile(new URL(file, directory))).toString('base64')
    return art
}

// File URLs cannot fetch sibling ES modules. Embed the shipped sources at build time.
function imports(source, file, resolve) {
    return source.replace(/(\bfrom\s*['"])([^'"]+)(['"])/g, (match, before, name, after) => {
        const target = name === 'three' ? three : name.startsWith('three/addons/') ?
            name.replace('three/addons/', 'www/assets/threejs/') : posix.join(posix.dirname(file), name)
        return before + resolve(target) + after
    })
}

export async function portableWorker() {
    // Classic blob workers also work on opaque file origins. Preserve each
    // module's private scope and expose only the names its dependents import.
    const workerParts = []
    const visited = new Set()
    async function include(file) {
        if (visited.has(file)) return
        visited.add(file)
        let source = await read(file)
        for (const match of source.matchAll(/^import\s+(\{[^}]+\}|\w+)\s+from\s+['"]([^'"]+)['"][^\n]*$/gm)) {
            const target = posix.join(posix.dirname(file),match[2])
            if (target.endsWith('.json')) {
                const json = JSON.stringify(JSON.parse(await read(target)))
                source = source.replace(match[0],() => 'const '+match[1]+' = '+json)
            } else {
                await include(target)
            }
        }
        const exported = [...source.matchAll(/^export (?:class|const|function) (\w+)/gm)].map(match => match[1]).join(', ')
        const body = source.replace(/^import\s*\{[^}]+\}\s*from\s*'[^']+';?\s*$/gm, '').replace(/^export /gm, '')
        workerParts.push((exported ? 'const {' + exported + '} = ' : '') + '(() => {\n' + body + '\nreturn {' + exported + '}\n})();')
    }
    await include('web/simulation/SoloWorker.mjs')
    return workerParts.join('\n')
}

export async function portableSwitchyard() {
    const urls = {}
    for (const file of dependencies) {
        const source = await read(file)
        urls[file] = encode(file === three ? source : imports(source, file, target => target))
    }
    const workerSource = await portableWorker()
    const layouts = {}
    for (const map of ['switchyard','infirmary','relay','depot','default']) layouts[map] = JSON.parse(await read('www/resources/map/' + map + '.layout.json'))
    const boot = `<script type="application/json" id="alarm-art">${JSON.stringify(await portableArt())}</script>
<script type="importmap">${JSON.stringify({imports: urls})}</script>
<script type="module">
try {
    const {launch} = await import('${entry}')
    await launch(${JSON.stringify(layouts)}, () => URL.createObjectURL(new Blob([${JSON.stringify(workerSource)}], {type:'text/javascript'})), ${JSON.stringify(shop.map(({buy,name,price,team}) => ({buy,name,price,team})))})
} catch (error) {
    const failure = document.getElementById('failure')
    failure.hidden = false
    failure.textContent = 'Could not open the game. ' + error.message
    console.error(error)
}
</script>`
    return (await read('web/solo/switchyard.template.html')).replace('<!-- PORTABLE_GAME -->', () => boot)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    await writeFile(new URL('www/switchyard.html', root), await portableSwitchyard())
}
