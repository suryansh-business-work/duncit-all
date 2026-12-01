/**
 * The editor page's table actions, the ten the portal's Table menu has. Each
 * works on a grid of the table, one entry per column of every row, so cells
 * that run over several rows or columns keep their shape.
 */
export const EDITOR_TABLE_SCRIPT = String.raw`
  var NEW_TABLE_ROWS = 3;
  var NEW_TABLE_COLUMNS = 3;

  function newCell(tag) {
    var cell = document.createElement(tag);
    cell.appendChild(blankParagraph());
    return cell;
  }

  function newRow(tag, columns) {
    var row = document.createElement('tr');
    for (var column = 0; column < columns; column += 1) row.appendChild(newCell(tag));
    return row;
  }

  /* grid[row][column] is the cell that covers that place. */
  function gridOf(table) {
    var grid = [];
    each(table.rows, function (row, at) {
      grid[at] = grid[at] || [];
      var column = 0;
      each(row.cells, function (cell) {
        while (grid[at][column]) column += 1;
        for (var down = 0; down < cell.rowSpan; down += 1) {
          grid[at + down] = grid[at + down] || [];
          for (var across = 0; across < cell.colSpan; across += 1) grid[at + down][column + across] = cell;
        }
        column += cell.colSpan;
      });
    });
    return grid.slice(0, table.rows.length);
  }

  function widthOf(grid) {
    return Math.max.apply(null, grid.map(function (line) { return line.length; }));
  }

  function placeOf(grid, cell) {
    for (var row = 0; row < grid.length; row += 1) {
      var column = grid[row].indexOf(cell);
      if (column >= 0) return { row: row, column: column };
    }
    return { row: 0, column: 0 };
  }

  function distinct(cells) {
    return cells.filter(function (cell, at) { return Boolean(cell) && cells.indexOf(cell) === at; });
  }

  /* The first cell written in that row at or after a column, to insert before. */
  function cellFrom(grid, table, row, column) {
    for (var at = column; at < grid[row].length; at += 1) {
      var cell = grid[row][at];
      if (cell && cell.parentNode === table.rows[row]) return cell;
    }
    return null;
  }

  function isHeaderRow(row) {
    return row.cells.length > 0 && Array.prototype.every.call(row.cells, function (cell) { return cell.nodeName === 'TH'; });
  }

  function removeTable(table) {
    var next = table.nextElementSibling || table.previousElementSibling;
    if (!next) next = table.parentNode.insertBefore(blankParagraph(), table);
    remove(table);
    caretIn(next);
  }

  function insertTable() {
    var table = document.createElement('table');
    var body = table.appendChild(document.createElement('tbody'));
    body.appendChild(newRow('th', NEW_TABLE_COLUMNS));
    for (var row = 1; row < NEW_TABLE_ROWS; row += 1) body.appendChild(newRow('td', NEW_TABLE_COLUMNS));
    insertBlock(table, editor);
    caretIn(table.rows[0].cells[0]);
  }

  function addRow(table, cell, after) {
    var grid = gridOf(table);
    var index = placeOf(grid, cell).row + (after ? cell.rowSpan : 0);
    var row = document.createElement('tr');
    var above = grid[index - 1] || [];
    var below = grid[index] || [];
    for (var column = 0; column < widthOf(grid); column += 1) {
      var covering = below[column];
      if (!covering || covering !== above[column]) row.appendChild(newCell('td'));
      else if (below.indexOf(covering) === column) covering.rowSpan += 1;
    }
    var next = table.rows[index];
    if (next) next.parentNode.insertBefore(row, next);
    else table.rows[table.rows.length - 1].parentNode.appendChild(row);
    if (row.cells.length > 0) caretIn(row.cells[0]);
  }

  function deleteRow(table, cell) {
    if (table.rows.length < 2) return removeTable(table);
    var grid = gridOf(table);
    var index = placeOf(grid, cell).row;
    var row = table.rows[index];
    distinct(grid[index]).forEach(function (current) {
      if (current.rowSpan < 2) return;
      // A cell that starts here goes on in the next row.
      if (current.parentNode === row) {
        var from = grid[index].indexOf(current) + current.colSpan;
        table.rows[index + 1].insertBefore(current, cellFrom(grid, table, index + 1, from));
      }
      current.rowSpan -= 1;
    });
    remove(row);
    var left = table.rows[Math.min(index, table.rows.length - 1)];
    caretIn(left.cells[0] || table);
  }

  function columnGroup(table, index, add) {
    var group = table.querySelector('colgroup');
    if (!group) return;
    if (add) group.insertBefore(document.createElement('col'), group.children[index] || null);
    else if (group.children[index]) remove(group.children[index]);
  }

  function addColumn(table, cell, after) {
    var grid = gridOf(table);
    var index = placeOf(grid, cell).column + (after ? cell.colSpan : 0);
    var widened = [];
    grid.forEach(function (line, at) {
      var left = index > 0 ? line[index - 1] : null;
      var right = line[index];
      if (left && left === right) {
        if (widened.indexOf(right) < 0) right.colSpan += 1;
        widened.push(right);
        return;
      }
      var row = table.rows[at];
      row.insertBefore(newCell(isHeaderRow(row) ? 'th' : 'td'), cellFrom(grid, table, at, index));
    });
    columnGroup(table, index, true);
  }

  function deleteColumn(table, cell) {
    var grid = gridOf(table);
    if (widthOf(grid) < 2) return removeTable(table);
    var index = placeOf(grid, cell).column;
    distinct(grid.map(function (line) { return line[index]; })).forEach(function (current) {
      if (current.colSpan > 1) current.colSpan -= 1;
      else remove(current);
    });
    columnGroup(table, index, false);
    caretIn(table.querySelector('td,th') || table);
  }

  function toggleHeaderRow(table) {
    var row = table.rows[0];
    var tag = isHeaderRow(row) ? 'td' : 'th';
    keepSelection(function () {
      each(row.cells, function (cell) { rename(cell, tag); });
    });
  }

  function mergeCells(table, first, last) {
    var grid = gridOf(table);
    var a = placeOf(grid, first);
    var b = placeOf(grid, last);
    var top = Math.min(a.row, b.row);
    var left = Math.min(a.column, b.column);
    var bottom = Math.max(a.row + first.rowSpan, b.row + last.rowSpan);
    var right = Math.max(a.column + first.colSpan, b.column + last.colSpan);
    var cells = [];
    for (var row = top; row < bottom; row += 1) cells = cells.concat(grid[row].slice(left, right));
    cells = distinct(cells);
    // A cell that reaches out of the selection would leave a hole behind it.
    var reachesOut = cells.some(function (cell) {
      var at = placeOf(grid, cell);
      return at.row < top || at.column < left || at.row + cell.rowSpan > bottom || at.column + cell.colSpan > right;
    });
    if (reachesOut) return;
    var keep = grid[top][left];
    cells.forEach(function (cell) {
      if (cell === keep) return;
      if (cell.textContent.trim() || cell.querySelector('img')) {
        if (!keep.textContent.trim() && !keep.querySelector('img')) keep.textContent = '';
        while (cell.firstChild) keep.appendChild(cell.firstChild);
      }
      remove(cell);
    });
    keep.colSpan = right - left;
    keep.rowSpan = bottom - top;
    caretIn(keep);
  }

  function splitCell(table, cell) {
    var columns = cell.colSpan;
    var rows = cell.rowSpan;
    var grid = gridOf(table);
    var at = placeOf(grid, cell);
    cell.removeAttribute('colspan');
    cell.removeAttribute('rowspan');
    for (var row = 0; row < rows; row += 1) {
      var before = row === 0 ? cell.nextSibling : cellFrom(grid, table, at.row + row, at.column + columns);
      for (var column = row === 0 ? 1 : 0; column < columns; column += 1) {
        table.rows[at.row + row].insertBefore(newCell(cell.nodeName), before);
      }
    }
    caretIn(cell);
  }

  function mergeOrSplit(table, cell) {
    var range = activeRange();
    var last = closest(range.endContainer, ['TD', 'TH']);
    if (last && last !== cell && table.contains(last)) mergeCells(table, cell, last);
    else splitCell(table, cell);
  }

  var TABLE_ACTIONS = {
    addRowBefore: function (table, cell) { addRow(table, cell, false); },
    addRowAfter: function (table, cell) { addRow(table, cell, true); },
    deleteRow: deleteRow,
    addColumnBefore: function (table, cell) { addColumn(table, cell, false); },
    addColumnAfter: function (table, cell) { addColumn(table, cell, true); },
    deleteColumn: deleteColumn,
    toggleHeaderRow: toggleHeaderRow,
    mergeOrSplit: mergeOrSplit,
    remove: removeTable,
  };

  function runTable(action) {
    if (action === 'insert') {
      insertTable();
      return;
    }
    var cell = closest(anchorNode(), ['TD', 'TH']);
    var table = closest(cell, ['TABLE']);
    if (cell && table && TABLE_ACTIONS[action]) TABLE_ACTIONS[action](table, cell);
  }
`;
