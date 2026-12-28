import QtQuick
import qs.Commons
import qs.Ui

Item {
  id: root

  property string title: ""
  property string note: ""
  property bool checked: false
  property bool selectable: true

  signal toggled()

  width: parent ? parent.width : implicitWidth
  implicitHeight: Math.max(selectable ? toggle.implicitHeight : 0, labels.implicitHeight) + Style.space(4)

  Column {
    id: labels
    anchors.left: parent.left
    anchors.right: root.selectable ? toggle.left : parent.right
    anchors.rightMargin: root.selectable ? Style.space(10) : 0
    anchors.verticalCenter: parent.verticalCenter

    TextLabel {
      width: parent.width
      text: root.title
    }

    TextLabel {
      visible: root.note !== ""
      width: parent.width
      text: root.note
      muted: true
      font.pixelSize: Style.font.caption
    }
  }

  ToggleSwitch {
    id: toggle
    visible: root.selectable
    anchors.right: parent.right
    anchors.verticalCenter: parent.verticalCenter
    checked: root.checked
    onToggled: root.toggled()
  }
}
