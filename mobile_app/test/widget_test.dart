import 'package:flutter_test/flutter_test.dart';
import 'package:renvora_ems/main.dart';

void main() {
  test('Default portal URL targets live Renvora dashboard', () {
    expect(kPortalUrl, 'https://dashboard.renvoratech.com');
  });
}
