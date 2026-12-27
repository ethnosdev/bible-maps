import 'dart:ui';

/// Minimal zero-dependency parser for SVG path `d` strings into a Flutter [Path].
///
/// Supports `M/m`, `L/l`, `H/h`, `V/v`, `C/c`, `S/s`, `Q/q`, `T/t`, and `Z/z`.
/// Arc commands (`A/a`) are not emitted by the bible-maps bundle compiler.
Path parseSvgPath(String d) {
  final path = Path();
  if (d.isEmpty) return path;

  final tokens = _tokenize(d);
  var i = 0;
  String? cmd;
  var cx = 0.0;
  var cy = 0.0;
  var startX = 0.0;
  var startY = 0.0;
  double? lastCtrlX;
  double? lastCtrlY;
  String? lastCmd;

  bool hasNumber() => i < tokens.length && !_isCommand(tokens[i]);
  double nextNumber() {
    if (i >= tokens.length) {
      throw FormatException('Unexpected end of SVG path data near "$cmd"');
    }
    return double.parse(tokens[i++]);
  }

  while (i < tokens.length) {
    if (_isCommand(tokens[i])) {
      cmd = tokens[i++];
    } else if (cmd == null) {
      throw FormatException('SVG path must start with a command: ${tokens[i]}');
    }

    switch (cmd) {
      case 'M':
        cx = nextNumber();
        cy = nextNumber();
        path.moveTo(cx, cy);
        startX = cx;
        startY = cy;
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
        // Implicit subsequent coordinate pairs are treated as L.
        cmd = 'L';
      case 'm':
        cx += nextNumber();
        cy += nextNumber();
        path.moveTo(cx, cy);
        startX = cx;
        startY = cy;
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
        cmd = 'l';
      case 'L':
        do {
          cx = nextNumber();
          cy = nextNumber();
          path.lineTo(cx, cy);
        } while (hasNumber());
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
      case 'l':
        do {
          cx += nextNumber();
          cy += nextNumber();
          path.lineTo(cx, cy);
        } while (hasNumber());
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
      case 'H':
        do {
          cx = nextNumber();
          path.lineTo(cx, cy);
        } while (hasNumber());
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
      case 'h':
        do {
          cx += nextNumber();
          path.lineTo(cx, cy);
        } while (hasNumber());
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
      case 'V':
        do {
          cy = nextNumber();
          path.lineTo(cx, cy);
        } while (hasNumber());
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
      case 'v':
        do {
          cy += nextNumber();
          path.lineTo(cx, cy);
        } while (hasNumber());
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
      case 'C':
        do {
          final x1 = nextNumber();
          final y1 = nextNumber();
          final x2 = nextNumber();
          final y2 = nextNumber();
          final x = nextNumber();
          final y = nextNumber();
          path.cubicTo(x1, y1, x2, y2, x, y);
          lastCtrlX = x2;
          lastCtrlY = y2;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 'c':
        do {
          final x1 = cx + nextNumber();
          final y1 = cy + nextNumber();
          final x2 = cx + nextNumber();
          final y2 = cy + nextNumber();
          final x = cx + nextNumber();
          final y = cy + nextNumber();
          path.cubicTo(x1, y1, x2, y2, x, y);
          lastCtrlX = x2;
          lastCtrlY = y2;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 'S':
        do {
          final isCubic = lastCmd == 'C' || lastCmd == 'c' || lastCmd == 'S' || lastCmd == 's';
          final x1 = isCubic && lastCtrlX != null ? 2 * cx - lastCtrlX : cx;
          final y1 = isCubic && lastCtrlY != null ? 2 * cy - lastCtrlY : cy;
          final x2 = nextNumber();
          final y2 = nextNumber();
          final x = nextNumber();
          final y = nextNumber();
          path.cubicTo(x1, y1, x2, y2, x, y);
          lastCtrlX = x2;
          lastCtrlY = y2;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 's':
        do {
          final isCubic = lastCmd == 'C' || lastCmd == 'c' || lastCmd == 'S' || lastCmd == 's';
          final x1 = isCubic && lastCtrlX != null ? 2 * cx - lastCtrlX : cx;
          final y1 = isCubic && lastCtrlY != null ? 2 * cy - lastCtrlY : cy;
          final x2 = cx + nextNumber();
          final y2 = cy + nextNumber();
          final x = cx + nextNumber();
          final y = cy + nextNumber();
          path.cubicTo(x1, y1, x2, y2, x, y);
          lastCtrlX = x2;
          lastCtrlY = y2;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 'Q':
        do {
          final x1 = nextNumber();
          final y1 = nextNumber();
          final x = nextNumber();
          final y = nextNumber();
          path.quadraticBezierTo(x1, y1, x, y);
          lastCtrlX = x1;
          lastCtrlY = y1;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 'q':
        do {
          final x1 = cx + nextNumber();
          final y1 = cy + nextNumber();
          final x = cx + nextNumber();
          final y = cy + nextNumber();
          path.quadraticBezierTo(x1, y1, x, y);
          lastCtrlX = x1;
          lastCtrlY = y1;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 'T':
        do {
          final isQuad = lastCmd == 'Q' || lastCmd == 'q' || lastCmd == 'T' || lastCmd == 't';
          final x1 = isQuad && lastCtrlX != null ? 2 * cx - lastCtrlX : cx;
          final y1 = isQuad && lastCtrlY != null ? 2 * cy - lastCtrlY : cy;
          final x = nextNumber();
          final y = nextNumber();
          path.quadraticBezierTo(x1, y1, x, y);
          lastCtrlX = x1;
          lastCtrlY = y1;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 't':
        do {
          final isQuad = lastCmd == 'Q' || lastCmd == 'q' || lastCmd == 'T' || lastCmd == 't';
          final x1 = isQuad && lastCtrlX != null ? 2 * cx - lastCtrlX : cx;
          final y1 = isQuad && lastCtrlY != null ? 2 * cy - lastCtrlY : cy;
          final x = cx + nextNumber();
          final y = cy + nextNumber();
          path.quadraticBezierTo(x1, y1, x, y);
          lastCtrlX = x1;
          lastCtrlY = y1;
          cx = x;
          cy = y;
          lastCmd = cmd;
        } while (hasNumber());
      case 'Z':
      case 'z':
        path.close();
        cx = startX;
        cy = startY;
        lastCtrlX = null;
        lastCtrlY = null;
        lastCmd = cmd;
        cmd = null;
      default:
        throw FormatException('Unsupported SVG path command: $cmd');
    }
  }

  return path;
}

final _tokenRegex = RegExp(
  r'[MmLlHhVvCcSsQqTtZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?',
);

List<String> _tokenize(String d) =>
    _tokenRegex.allMatches(d).map((m) => m.group(0)!).toList(growable: false);

bool _isCommand(String token) =>
    token.length == 1 && RegExp(r'[A-Za-z]').hasMatch(token);
