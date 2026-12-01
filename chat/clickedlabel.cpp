#include "clickedlabel.h"

ClickedLabel::ClickedLabel(QWidget* parent) : QLabel(parent), _curState(ClickLabelState::Normal) {
    // 进入后鼠标选中为手
    this->setCursor(Qt::PointingHandCursor);
    setFocusPolicy(Qt::StrongFocus);
}

void ClickedLabel::mousePressEvent(QMouseEvent* event) {
    _activation.press(this, event);
    QLabel::mousePressEvent(event);
}

void ClickedLabel::mouseReleaseEvent(QMouseEvent* event) {
    if (_activation.release(this, event)) {
        setCurState(_curState == Normal ? Selected : Normal);
        emit clicked();
    }
    QLabel::mouseReleaseEvent(event);
}

void ClickedLabel::enterEvent(QEnterEvent* event) {
    if (_curState == ClickLabelState::Normal) {
        setProperty("state", _normal_hover);
        repolish(this);
        update();
    } else {
        setProperty("state", _select_hover);
        repolish(this);
        update();
    }

    QLabel::enterEvent(event);
}

void ClickedLabel::leaveEvent(QEvent* event) {
    if (_curState == ClickLabelState::Normal) {
        setProperty("state", _normal_leave);
        repolish(this);
        update();
    } else {
        setProperty("state", _select_leave);
        repolish(this);
        update();
    }

    QLabel::leaveEvent(event);
}

// 用于保存每种状态
void ClickedLabel::setState(QString normal_leave, QString normal_hover, QString normal_press, QString select_leave,
    QString select_hover, QString select_press) {
    _normal_leave = normal_leave;
    _normal_hover = normal_hover;
    _normal_press = normal_press;

    _select_leave = select_leave;
    _select_hover = select_hover;
    _select_press = select_press;

    setProperty("state", normal_leave);
    repolish(this);
}

ClickLabelState ClickedLabel::getCurState() {
    return _curState;
}

bool ClickedLabel::setCurState(ClickLabelState state) {
    _curState = state;

    if (_curState == ClickLabelState::Normal) {
        setProperty("state", _normal_leave);
        repolish(this);
    } else if (_curState == ClickLabelState::Selected) {
        setProperty("state", _select_leave);
        repolish(this);
    }

    return true;
}

void ClickedLabel::resetNormalState() {
    _curState = ClickLabelState::Normal;
    setProperty("state", _normal_leave);
    repolish(this);
}

void ClickedLabel::keyPressEvent(QKeyEvent* event) {
    if (_activation.keyPress(event)) {
        event->accept();
        return;
    }
    QLabel::keyPressEvent(event);
}

void ClickedLabel::keyReleaseEvent(QKeyEvent* event) {
    if (_activation.keyRelease(event)) {
        setCurState(_curState == Normal ? Selected : Normal);
        emit clicked();
        event->accept();
        return;
    }
    QLabel::keyReleaseEvent(event);
}

void ClickedLabel::focusOutEvent(QFocusEvent* event) {
    _activation.cancel();
    QLabel::focusOutEvent(event);
}
