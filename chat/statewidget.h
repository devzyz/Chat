#ifndef STATEWIDGET_H
#define STATEWIDGET_H

#include <QWidget>
#include "clickactivation.h"
#include "global.h"
#include <QLabel>

// 管理侧边栏入口的选中样式、点击通知和提醒红点。
class StateWidget : public QWidget {
    Q_OBJECT
public:
    /** @brief 初始化对象，用于按鼠标交互状态更新自绘组件样式。 */
    explicit StateWidget(QWidget* parent = nullptr);

    /** @brief 设置控件各交互状态对应的样式名称。 */
    void setState(QString leave = "", QString hover = "", QString select = "");

    // 返回侧边栏入口的选中状态。
    ClickLabelState getCurState();
    // 清除选中状态并恢复默认样式。
    void clearState();

    // 设置选中状态并立即更新侧边栏样式。
    void setSelected(bool bselected);
    // 创建提醒红点，初始隐藏。
    void addRedPoint();
    // 切换提醒红点的可见性。
    void showRedPoint(bool show = true);

protected:
    /** @brief 绘制当前控件的背景、边框或内容，遵循 Qt GUI 线程事件约束。 */
    void paintEvent(QPaintEvent* event) override;

    // 记录控件内的左键按下，供释放时判断是否激活。
    virtual void mousePressEvent(QMouseEvent* ev) override;
    // 有效左键释放时选中此入口并发出点击信号。
    virtual void mouseReleaseEvent(QMouseEvent* ev) override;
    // 鼠标进入未选中的入口时显示悬停样式。
    virtual void enterEvent(QEnterEvent* event) override;
    // 鼠标离开未选中的入口时恢复默认样式。
    virtual void leaveEvent(QEvent* event) override;

private:
    QString _leave;
    QString _hover;
    QString _select;

    ClickLabelState _curState;
    QLabel* _red_point;

protected:
    /** @brief 记录键盘激活，不在按下时改变业务状态。 */
    void keyPressEvent(QKeyEvent* event) override;
    /** @brief 有效键盘释放触发一次操作。 */
    void keyReleaseEvent(QKeyEvent* event) override;
    /** @brief 失焦取消未完成的操作。 */
    void focusOutEvent(QFocusEvent* event) override;

private:
    ClickActivation _activation;
signals:
    /** @brief 通知用户完成一次有效点击。 */
    void clicked(void);
};

#endif // STATEWIDGET_H
