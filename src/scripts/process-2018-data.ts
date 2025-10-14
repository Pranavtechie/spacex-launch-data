
import { parse } from 'node-html-parser';
import fs from 'fs/promises';
import path from 'path';

const inputFile = path.join(import.meta.dir, '../../data/2018.html');
const outputFile = path.join(import.meta.dir, '../../data/2018.cleaned.json');

const cleanString = (str: string) => {
  if (typeof str !== 'string') {
    return str;
  }
  let cleaned = str.replace(/\n/g, '').replace(/&nbsp;/g, ' ').replace(/\u00a0/g, ' ').replace(/(\d{4})(\d{2}:\d{2})/, '$1 $2');
  let result = '';
  let inBrackets = false;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '[') {
      inBrackets = true;
    } else if (cleaned[i] === ']') {
      inBrackets = false;
    } else if (!inBrackets) {
      result += cleaned[i];
    }
  }
  return result.trim();
};

const toCamelCase = (str: string) => {
  return str.replace(/[^a-zA-Z0-9]+(.)?/g, (match, chr) => chr ? chr.toUpperCase() : '').replace(/^./, (match) => match.toLowerCase());
};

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
    headers.push(toCamelCase(cleanString(header.structuredText)));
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
        flightData[header] = [cleanString(cell.structuredText)];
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
                cleanString(nextCells[nextCellIndex].structuredText)
              );
              nextCellIndex++;
            }
          }
        }
        nextRowIndex++;
      }

      // Clean up single-entry arrays and process date
      const cleanedFlightData: any = {};
      for (const key in flightData) {
        if (key === 'dateAndtimeUTC') {
          cleanedFlightData['dateTimeUtc'] = new Date(flightData[key][0]);
          if (flightData[key].length > 1) {
            cleanedFlightData['description'] = flightData[key][1];
          }
        } else {
          if (flightData[key].length === 1) {
            cleanedFlightData[key] = flightData[key][0];
          } else {
            cleanedFlightData[key] = flightData[key];
          }
        }
      }

      if (cleanedFlightData.hideFlightNo) {
        cleanedFlightData.flightNo = cleanedFlightData.hideFlightNo;
        delete cleanedFlightData.hideFlightNo;
      }

      data.push(cleanedFlightData);
      i = nextRowIndex;
    } else {
      i++;
    }
  }

  await fs.writeFile(outputFile, JSON.stringify(data, null, 2));
  console.log('Successfully parsed and wrote to', outputFile);
}

main().catch(console.error);
