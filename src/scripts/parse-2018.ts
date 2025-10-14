
import { parse } from 'node-html-parser';
import fs from 'fs/promises';
import path from 'path';

const inputFile = path.join(import.meta.dir, '../../data/2018.html');
const outputFile = path.join(import.meta.dir, '../../data/2018.parsed.json');

async function main() {
  const html = await fs.readFile(inputFile, 'utf-8');
  const root = parse(html);
  const table = root.querySelector('tbody');
  if (!table) {
    console.error('Table not found');
    return;
  }

  const rows = table.querySelectorAll('tr');
  const headers: string[] = [];
  const headerElements = rows[0].querySelectorAll('th');
  for (const header of headerElements) {
    headers.push(header.structuredText.replace(/\n/g, ' ').trim());
  }

  const data = [];
  let i = 1;
  while (i < rows.length) {
    const row = rows[i];
    if (row.hasAttribute('id')) {
      const flightData: any = {};
      const rowspans: { [key: number]: number } = {};
      let cellIndex = 0;
      const cells = row.querySelectorAll('th, td');
      for (const cell of cells) {
        const rowspan = parseInt(cell.getAttribute('rowspan') ?? '1', 10);
        if (rowspan > 1) {
          rowspans[cellIndex] = rowspan;
        }
        const header = headers[cellIndex];
        flightData[header] = [cell.structuredText.replace(/\n/g, ' ').trim()];
        cellIndex++;
      }

      let nextRowIndex = i + 1;
      while (
        nextRowIndex < rows.length &&
        !rows[nextRowIndex].hasAttribute('id')
      ) {
        const nextRow = rows[nextRowIndex];
        const nextCells = nextRow.querySelectorAll('td');
        let nextCellIndex = 0;
        for (let j = 0; j < headers.length; j++) {
          if (rowspans[j] && rowspans[j] > 1) {
            rowspans[j]--;
          } else if (flightData[headers[j]]) {
            if (nextCells[nextCellIndex]) {
              flightData[headers[j]].push(
                nextCells[nextCellIndex].structuredText.replace(/\n/g, ' ').trim()
              );
              nextCellIndex++;
            }
          }
        }
        nextRowIndex++;
      }
      data.push(flightData);
      i = nextRowIndex;
    } else {
      i++;
    }
  }

  // Clean up single-entry arrays
  for (const item of data) {
    for (const key in item) {
      if (item[key].length === 1) {
        item[key] = item[key][0];
      }
    }
  }

  await fs.writeFile(outputFile, JSON.stringify(data, null, 2));
  console.log('Successfully parsed and wrote to', outputFile);
}

main().catch(console.error);
