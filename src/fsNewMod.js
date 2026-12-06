const vscode = require('vscode');

// Comando "Ian Modding: Novo mod FS": pergunta os dados e cria a pasta do mod.
//
//   FS25_<Nome>/
//     modDesc.xml
//     XML/<Nome>.xml
//     I3D/  Store/  textures/

const CATEGORIES = [
  { label: 'sheds', description: 'Galpões' },
  { label: 'storages', description: 'Armazéns' },
  { label: 'silos', description: 'Silos' },
  { label: 'animalpens', description: 'Animais' },
  { label: 'productionPoints', description: 'Produção' },
  { label: 'placeableMisc', description: 'Diversos' }
];

async function newFsMod(targetFolder) {
  const config = vscode.workspace.getConfiguration('ianModding.fs');

  const nameEn = await ask('Nome do mod em inglês', 'South American Shed');
  if (!nameEn) return;
  const nameBr = await ask('Nome em português (br)', nameEn, nameEn);
  if (nameBr === undefined) return;
  const author = await ask('Autor', config.get('author', 'ian'), config.get('author', 'ian'));
  if (author === undefined) return;
  const price = await askNumber('Preço', '25000');
  if (price === undefined) return;
  const upkeep = await askNumber('Manutenção diária', '60');
  if (upkeep === undefined) return;
  const category = await vscode.window.showQuickPick(CATEGORIES, { placeHolder: 'Categoria da loja' });
  if (!category) return;

  const id = toId(nameEn);
  const prefix = config.get('folderPrefix', 'FS25_');

  const parent = targetFolder instanceof vscode.Uri ? targetFolder : await pickParentFolder();
  if (!parent) return;
  const root = vscode.Uri.joinPath(parent, `${prefix}${id}`);

  try {
    await vscode.workspace.fs.stat(root);
    vscode.window.showErrorMessage(`A pasta ${prefix}${id} já existe aí.`);
    return;
  } catch {
    // não existe: pode criar
  }

  const data = {
    id,
    nameEn: escapeXml(nameEn),
    nameBr: escapeXml(nameBr),
    author: escapeXml(author),
    price,
    upkeep,
    category: category.label,
    descVersion: config.get('descVersion', 111)
  };

  for (const dir of ['XML', 'I3D', 'Store', 'textures']) {
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(root, dir));
  }
  await write(vscode.Uri.joinPath(root, 'modDesc.xml'), modDescXml(data));
  const itemXml = vscode.Uri.joinPath(root, 'XML', `${id}.xml`);
  await write(itemXml, placeableXml(data));

  await vscode.window.showTextDocument(vscode.Uri.joinPath(root, 'modDesc.xml'));
  vscode.window.showInformationMessage(`Mod ${prefix}${id} criado!`);
}

async function ask(prompt, placeHolder, value) {
  return vscode.window.showInputBox({ prompt, placeHolder, value, ignoreFocusOut: true });
}

async function askNumber(prompt, value) {
  return vscode.window.showInputBox({
    prompt,
    value,
    ignoreFocusOut: true,
    validateInput: (v) => (/^\d+$/.test(v) ? null : 'Use só números')
  });
}

async function pickParentFolder() {
  const folders = vscode.workspace.workspaceFolders;
  if (folders && folders.length === 1) return folders[0].uri;
  const picked = await vscode.window.showOpenDialog({
    canSelectFolders: true,
    canSelectFiles: false,
    openLabel: 'Criar o mod aqui'
  });
  return picked && picked[0];
}

function toId(name) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('');
}

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function write(uri, text) {
  return vscode.workspace.fs.writeFile(uri, Buffer.from(text, 'utf8'));
}

function modDescXml(d) {
  return `<?xml version="1.0" encoding="utf-8" standalone="no" ?>
<modDesc descVersion="${d.descVersion}">
    <author>${d.author}</author>
    <version>1.0.0.0</version>

    <title>
        <en>${d.nameEn}</en>
        <de>${d.nameEn}</de>
        <fr>${d.nameEn}</fr>
        <br>${d.nameBr}</br>
    </title>

    <description>
        <en><![CDATA[${d.nameEn}

Category: ${d.category}
Price: $${d.price}
Daily upkeep: $${d.upkeep}
]]></en>
        <de><![CDATA[${d.nameEn}

Preis: ${d.price}€
Täglicher Unterhalt: ${d.upkeep}€
]]></de>
        <fr><![CDATA[${d.nameEn}

Prix: ${d.price}€
Entretien quotidien: ${d.upkeep}€
]]></fr>
        <br><![CDATA[${d.nameBr}

Preço: ${d.price} €
Manutenção diária: ${d.upkeep} €
]]></br>
    </description>

    <iconFilename>icon_${d.id}.dds</iconFilename>

    <multiplayer supported="true"/>

    <storeItems>
        <storeItem xmlFilename="XML/${d.id}.xml"/>
    </storeItems>
</modDesc>
`;
}

function placeableXml(d) {
  return `<?xml version="1.0" encoding="utf-8" standalone="no" ?>
<placeable type="simplePlaceable" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../../../../shared/xml/schema/placeable.xsd">
    <storeData>
        <name>
            <en>${d.nameEn}</en>
            <de>${d.nameEn}</de>
            <fr>${d.nameEn}</fr>
            <br>${d.nameBr}</br>
        </name>
        <image>Store/store_${d.id}.dds</image>
        <price>${d.price}</price>
        <dailyUpkeep>${d.upkeep}</dailyUpkeep>
        <lifetime>1000</lifetime>
        <rotation>0</rotation>
        <brand>None</brand>
        <species>PLACEABLE</species>
        <category>${d.category}</category>
        <brush>
            <type>placeable</type>
            <category>buildings</category>
            <tab>${d.category}</tab>
        </brush>
        <storeIconRendering>
            <settings cameraXRot="-5" cameraYRot="35" />
        </storeIconRendering>
    </storeData>

    <base>
        <filename>I3D/${d.id}.i3d</filename>
        <boughtWithFarmland>false</boughtWithFarmland>
        <canBeRenamed>true</canBeRenamed>
    </base>

    <placement useRandomYRotation="false" useManualYRotation="true">
        <testAreas>
            <testArea startNode="testArea1Start" endNode="testArea1End" />
        </testAreas>
        <sounds>
            <place template="medImp" />
        </sounds>
    </placement>

    <clearAreas>
        <clearArea startNode="clearArea1Start" widthNode="clearArea1Width" heightNode="clearArea1Height"/>
    </clearAreas>

    <leveling requireLeveling="true" maxSmoothDistance="10" maxSlope="75" maxEdgeAngle="30">
        <levelAreas>
            <levelArea startNode="levelArea1Start" widthNode="levelArea1Width" heightNode="levelArea1Height" groundType="asphalt"/>
        </levelAreas>
    </leveling>

    <i3dMappings>
        <i3dMapping id="clearArea1Start" node="0|0"/>
        <i3dMapping id="clearArea1Width" node="0|0|0"/>
        <i3dMapping id="clearArea1Height" node="0|0|1"/>
        <i3dMapping id="levelArea1Start" node="1|0"/>
        <i3dMapping id="levelArea1Width" node="1|0|0"/>
        <i3dMapping id="levelArea1Height" node="1|0|1"/>
        <i3dMapping id="testArea1Start" node="2|0"/>
        <i3dMapping id="testArea1End" node="2|0|0"/>
    </i3dMappings>
</placeable>
`;
}

module.exports = { newFsMod };
