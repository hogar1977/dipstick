import QtQuick
import qs.Commons
import qs.Commons as Commons

Text {
  property bool muted: false

  textFormat: Text.PlainText
  font.family: Style.font.family
  font.pixelSize: Style.font.body
  color: Commons.Color.foreground
  opacity: muted ? 0.62 : 1
  elide: width > 0 ? Text.ElideRight : Text.ElideNone
}
