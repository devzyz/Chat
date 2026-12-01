#include "statewidget.h"
#include <QVBoxLayout>
#include <QStyleOption>
#include <QPainter>
#include <QMouseEvent>

StateWidget::StateWidget(QWidget* parent) : QWidget(parent), _curState(ClickLabelState::Normal) {
    setCursor(Qt::PointingHandCursor);
    setFocusPolicy(Qt::StrongFocus);
    // 添加红点
    addRedPoint();
}

void StateWidget::setState(QString leave, QString hover, QString select) {
    _leave = leave;
    _hover = hover;
    _select = select;
    setProperty("state", _leave);
    repolish(this);
}

ClickLabelState StateWidget::getCurState() {
    return _curState;
}

void StateWidget::clearState() {
    _curState = ClickLabelState::Normal;
    setProperty("state", _leave);
    repolish(this);
    update();
}

void StateWidget::setSelected(bool bselected) {
    if (bselected) {
        _curState = ClickLabelState::Selected;
        setProperty("state", _select);
        repolish(this);
        update();
        return;
    }

    _curState = ClickLabelState::Normal;
    setProperty("state", _leave);
    repolish(this);
    update();
}

void StateWidget::addRedPoint() {
    // 添加红点
    _red_point = new QLabel();
    _red_point->setObjectName("red_point");
    QVBoxLayout* layout2 = new QVBoxLayout();

    _red_point->setAlignment(Qt::AlignCenter);
    layout2->addWidget(_red_point);
    layout2->setContentsMargins(0, 0, 0, 0);
    this->setLayout(layout2);
    _red_point->setVisible(false);
}

// 显示红点
void StateWidget::showRedPoint(bool show) {
    _red_point->setVisible(show);
}

// 为了让自定义样式生效
void StateWidget::paintEvent(QPaintEvent* event) {
    QStyleOption opt;
    opt.initFrom(this);
    QPainter p(this);
    style()->drawPrimitive(QStyle::PE_Widget, &opt, &p, this);
}

void StateWidget::mousePressEvent(QMouseEvent* event) {
    _activation.press(this, event);
    QWidget::mousePressEvent(event);
}

void StateWidget::mouseReleaseEvent(QMouseEvent* event) {
    if (_activation.release(this, event)) {
        setSelected(true);
        emit clicked();
    }
    QWidget::mouseReleaseEvent(event);
}

void StateWidget::enterEvent(QEnterEvent* event) {
    if (_curState == ClickLabelState::Normal) {
        setProperty("state", _hover);
        repolish(this);
        update();
    }
}

void StateWidget::leaveEvent(QEvent* event) {
    if (_curState == ClickLabelState::Normal) {
        setProperty("state", _leave);
        repolish(this);
        update();
    }
}

void StateWidget::keyPressEvent(QKeyEvent* event) {
    if (_activation.keyPress(event)) {
        event->accept();
        return;
    }
    QWidget::keyPressEvent(event);
}

void StateWidget::keyReleaseEvent(QKeyEvent* event) {
    if (_activation.keyRelease(event)) {
        setSelected(true);
        emit clicked();
        event->accept();
        return;
    }
    QWidget::keyReleaseEvent(event);
}

void StateWidget::focusOutEvent(QFocusEvent* event) {
    _activation.cancel();
    QWidget::focusOutEvent(event);
}
