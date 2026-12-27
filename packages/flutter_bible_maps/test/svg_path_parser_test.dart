import 'dart:ui';

import 'package:flutter_bible_maps/flutter_bible_maps.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('parses empty SVG path safely', () {
    final path = parseSvgPath('');
    expect(path.getBounds(), Rect.zero);
  });

  test('parses absolute polygon M/L/Z commands', () {
    final path = parseSvgPath('M10,20L110,20L110,70L10,70Z');
    expect(path.getBounds(), const Rect.fromLTRB(10, 20, 110, 70));
  });

  test('parses relative l, h, v, and implicit lineto after M', () {
    final path = parseSvgPath('M0,0 50,0v25h-20l-10,15Z');
    expect(path.getBounds(), const Rect.fromLTRB(0, 0, 50, 40));
  });

  test('parses scientific notation and negative decimals', () {
    final path = parseSvgPath('M-5.5,.5L1e2,-2.5Z');
    final bounds = path.getBounds();
    expect(bounds.left, closeTo(-5.5, 0.001));
    expect(bounds.right, closeTo(100, 0.001));
    expect(bounds.top, closeTo(-2.5, 0.001));
    expect(bounds.bottom, closeTo(0.5, 0.001));
  });

  test('parses cubic and quadratic curves', () {
    final path = parseSvgPath('M0,0 C10,20 30,20 40,0 Q50,-20 60,0');
    final bounds = path.getBounds();
    expect(bounds.left, closeTo(0, 0.001));
    expect(bounds.right, closeTo(60, 0.001));
  });

  test('throws FormatException on invalid leading number', () {
    expect(() => parseSvgPath('10,20'), throwsFormatException);
  });
}
